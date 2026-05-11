"""
Judge runner: pulls submission IDs from Redis, runs in Docker sandbox,
writes verdict back to DB, publishes SSE event.
"""
import asyncio
import json
import subprocess
import tempfile
import os
from datetime import datetime, timezone
from pathlib import Path

import asyncpg
import redis.asyncio as aioredis

from .sandbox import run_in_sandbox, CompileError, SandboxResult

DATABASE_URL = os.environ["DATABASE_URL"]
REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379")
JUDGE_IMAGE_PREFIX = os.environ.get("JUDGE_IMAGE_PREFIX", "hgoj-sandbox")

LANGUAGE_CONFIG = {
    "python3":    {"image": f"{JUDGE_IMAGE_PREFIX}-python",      "ext": "py",   "compile": None},
    "cpp17":      {"image": f"{JUDGE_IMAGE_PREFIX}-cpp",         "ext": "cpp",  "compile": ["g++", "-O2", "-std=c++17", "-o", "/code/solution", "/code/solution.cpp"]},
    "java17":     {"image": f"{JUDGE_IMAGE_PREFIX}-java",        "ext": "java", "compile": ["javac", "/code/solution.java"]},
    "javascript": {"image": f"{JUDGE_IMAGE_PREFIX}-node",        "ext": "js",   "compile": None},
}

RUN_CMD = {
    "python3":    ["python3", "/code/solution.py"],
    "cpp17":      ["/code/solution"],
    "java17":     ["java", "-cp", "/code", "solution"],
    "javascript": ["node", "/code/solution.js"],
}

TERMINAL_STATUSES = {"accepted", "wrong_answer", "time_limit_exceeded", "memory_limit_exceeded", "runtime_error", "compile_error"}


async def process_submission(sub_id: int, db: asyncpg.Connection, redis: aioredis.Redis):
    row = await db.fetchrow(
        """
        SELECT s.*, p.time_limit_ms, p.memory_limit_mb
        FROM submissions s
        JOIN problems p ON p.id = s.problem_id
        WHERE s.id = $1
        """,
        sub_id,
    )
    if not row:
        return

    await db.execute("UPDATE submissions SET status='running' WHERE id=$1", sub_id)
    await redis.publish(f"submission:{sub_id}", json.dumps({"status": "running"}))

    lang = row["language"]
    cfg = LANGUAGE_CONFIG.get(lang)
    if not cfg:
        await _write_verdict(db, redis, sub_id, "compile_error", {}, 0, 0, 0, "Unknown language")
        return

    test_cases = await db.fetch(
        "SELECT id, input, expected_output, weight FROM test_cases WHERE problem_id=$1 ORDER BY ordinal",
        row["problem_id"],
    )

    with tempfile.TemporaryDirectory() as tmpdir:
        src_path = Path(tmpdir) / f"solution.{cfg['ext']}"
        src_path.write_text(row["source_code"])

        # Compile if needed
        if cfg["compile"]:
            try:
                compile_output = run_compile(cfg["image"], str(src_path), cfg["compile"], row["memory_limit_mb"])
            except CompileError as e:
                await _write_verdict(db, redis, sub_id, "compile_error", {}, 0, 0, len(test_cases), str(e))
                return
        else:
            compile_output = None

        # Run test cases
        passed = 0
        total_weight = sum(tc["weight"] for tc in test_cases)
        passed_weight = 0
        details = []

        for tc in test_cases:
            result: SandboxResult = await asyncio.to_thread(
                run_testcase,
                cfg["image"],
                str(src_path),
                lang,
                tc["input"],
                row["time_limit_ms"],
                row["memory_limit_mb"],
            )

            expected = tc["expected_output"].rstrip()
            actual = (result.stdout or "").rstrip()
            tc_pass = (result.exit_code == 0 and actual == expected and result.verdict == "ok")

            if tc_pass:
                passed += 1
                passed_weight += tc["weight"]

            details.append({
                "id": tc["id"],
                "pass": tc_pass,
                "verdict": result.verdict,
                "time_ms": result.time_ms,
                "memory_mb": result.memory_mb,
            })

            if result.verdict in ("time_limit_exceeded", "memory_limit_exceeded"):
                # Record and continue other test cases but mark overall
                pass

        # Determine overall verdict
        if all(d["pass"] for d in details):
            verdict = "accepted"
        else:
            worst = _worst_verdict(details)
            verdict = worst

        score = round((passed_weight / total_weight) * 100, 2) if total_weight else 0
        await _write_verdict(
            db, redis, sub_id, verdict,
            {"cases": details},
            score, passed, len(test_cases),
            compile_output,
        )


def _worst_verdict(details: list[dict]) -> str:
    priority = ["compile_error", "runtime_error", "time_limit_exceeded", "memory_limit_exceeded", "wrong_answer"]
    seen = {d["verdict"] for d in details if not d["pass"]}
    for v in priority:
        if v in seen:
            return v
    return "wrong_answer"


async def _write_verdict(db, redis, sub_id, verdict, detail, score, passed, total, compile_output):
    await db.execute(
        """
        UPDATE submissions
        SET status=$1, verdict_detail=$2, score=$3, passed_cases=$4,
            total_cases=$5, compile_output=$6, judged_at=$7
        WHERE id=$8
        """,
        verdict, json.dumps(detail), score, passed, total,
        compile_output, datetime.now(timezone.utc), sub_id,
    )
    payload = {"status": verdict, "score": score, "passed": passed, "total": total}
    await redis.publish(f"submission:{sub_id}", json.dumps(payload))

    # Enqueue grade sync if accepted and has assignment
    row = await db.fetchrow("SELECT assignment_id, user_id FROM submissions WHERE id=$1", sub_id)
    if verdict == "accepted" and row and row["assignment_id"]:
        await redis.lpush("grade_sync_queue", json.dumps({"submission_id": sub_id}))


def run_compile(image: str, src_path: str, compile_cmd: list, memory_mb: int) -> str:
    """Run compilation inside a Docker container. Returns stdout or raises CompileError."""
    import shutil
    tmpdir = os.path.dirname(src_path)
    cmd = [
        "docker", "run", "--rm",
        "--network", "none",
        f"--memory={memory_mb}m",
        "--cpus=0.5",
        f"--volume={tmpdir}:/code",
        "--user=1000:1000",
        "--read-only",
        "--tmpfs=/tmp",
        image,
    ] + compile_cmd

    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
    if proc.returncode != 0:
        raise CompileError(proc.stderr or proc.stdout)
    return proc.stdout


def run_testcase(image: str, src_path: str, lang: str, stdin: str, tl_ms: int, mem_mb: int) -> "SandboxResult":
    from .sandbox import run_in_sandbox
    tmpdir = os.path.dirname(src_path)
    return run_in_sandbox(
        image=image,
        tmpdir=tmpdir,
        run_cmd=RUN_CMD[lang],
        stdin=stdin,
        time_limit_ms=tl_ms,
        memory_limit_mb=mem_mb,
    )


async def worker_loop():
    conn = await asyncpg.connect(DATABASE_URL)
    redis = aioredis.from_url(REDIS_URL, decode_responses=True)
    print("Judge worker started.")
    try:
        while True:
            item = await redis.brpop("judge_queue", timeout=5)
            if item:
                _, sub_id_str = item
                try:
                    await process_submission(int(sub_id_str), conn, redis)
                except Exception as e:
                    print(f"Error processing submission {sub_id_str}: {e}")
    finally:
        await conn.close()
        await redis.aclose()


if __name__ == "__main__":
    asyncio.run(worker_loop())
