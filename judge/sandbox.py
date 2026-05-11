"""
Docker sandbox execution wrapper.
Runs user code with strict resource limits and no network access.
"""
import subprocess
import time
from dataclasses import dataclass


class CompileError(Exception):
    pass


@dataclass
class SandboxResult:
    stdout: str
    stderr: str
    exit_code: int
    time_ms: int
    memory_mb: float
    verdict: str  # ok | time_limit_exceeded | memory_limit_exceeded | runtime_error


def run_in_sandbox(
    image: str,
    tmpdir: str,
    run_cmd: list[str],
    stdin: str,
    time_limit_ms: int,
    memory_limit_mb: int,
) -> SandboxResult:
    timeout_s = (time_limit_ms / 1000) + 2  # grace period for startup

    cmd = [
        "docker", "run", "--rm", "-i",
        "--network", "none",
        f"--memory={memory_limit_mb}m",
        "--memory-swap", f"{memory_limit_mb}m",
        "--cpus=0.5",
        "--pids-limit=64",
        f"--volume={tmpdir}:/code:ro",
        "--user=1000:1000",
        "--read-only",
        "--tmpfs=/tmp:size=64m",
        image,
    ] + run_cmd

    start = time.monotonic()
    try:
        proc = subprocess.run(
            cmd,
            input=stdin,
            capture_output=True,
            text=True,
            timeout=timeout_s,
        )
        elapsed_ms = int((time.monotonic() - start) * 1000)

        if proc.returncode == 137:  # OOM killed by Docker
            return SandboxResult(
                stdout="", stderr="", exit_code=137,
                time_ms=elapsed_ms, memory_mb=memory_limit_mb,
                verdict="memory_limit_exceeded",
            )

        if elapsed_ms > time_limit_ms:
            return SandboxResult(
                stdout=proc.stdout, stderr=proc.stderr, exit_code=proc.returncode,
                time_ms=elapsed_ms, memory_mb=0,
                verdict="time_limit_exceeded",
            )

        if proc.returncode != 0:
            return SandboxResult(
                stdout=proc.stdout, stderr=proc.stderr, exit_code=proc.returncode,
                time_ms=elapsed_ms, memory_mb=0,
                verdict="runtime_error",
            )

        return SandboxResult(
            stdout=proc.stdout, stderr=proc.stderr, exit_code=0,
            time_ms=elapsed_ms, memory_mb=0,
            verdict="ok",
        )

    except subprocess.TimeoutExpired:
        elapsed_ms = int(timeout_s * 1000)
        return SandboxResult(
            stdout="", stderr="Execution timed out", exit_code=-1,
            time_ms=elapsed_ms, memory_mb=0,
            verdict="time_limit_exceeded",
        )
