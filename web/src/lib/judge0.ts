import { Language } from "@/generated/prisma";

const JUDGE0_URL = process.env.JUDGE0_URL ?? "http://localhost:2358";
const JUDGE0_AUTH_TOKEN = process.env.JUDGE0_AUTH_TOKEN ?? "";

// https://ce.judge0.com/languages/
const LANGUAGE_IDS: Record<Language, number> = {
  PYTHON3: 71,
  CPP17: 54,
  JAVA17: 62,
  JAVASCRIPT: 93,
};

export interface Judge0Submission {
  token: string;
}

export interface Judge0Result {
  token: string;
  status: { id: number; description: string };
  stdout: string | null;
  stderr: string | null;
  compile_output: string | null;
  time: string | null;
  memory: number | null;
}

// Judge0 status IDs
export const JUDGE0_STATUS = {
  IN_QUEUE: 1,
  PROCESSING: 2,
  ACCEPTED: 3,
  WRONG_ANSWER: 4,
  TIME_LIMIT_EXCEEDED: 5,
  COMPILATION_ERROR: 6,
  RUNTIME_ERROR_SIGSEGV: 7,
  RUNTIME_ERROR_SIGXFSZ: 8,
  RUNTIME_ERROR_SIGFPE: 9,
  RUNTIME_ERROR_SIGABRT: 10,
  RUNTIME_ERROR_NZEC: 11,
  RUNTIME_ERROR_OTHER: 12,
  INTERNAL_ERROR: 13,
  EXEC_FORMAT_ERROR: 14,
  MEMORY_LIMIT_EXCEEDED: 15, // non-standard on some builds
} as const;

function buildHeaders(): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (JUDGE0_AUTH_TOKEN) h["X-Auth-Token"] = JUDGE0_AUTH_TOKEN;
  return h;
}

function b64(s: string): string {
  return Buffer.from(s).toString("base64");
}

function decodeb64(s: string | null): string {
  if (!s) return "";
  return Buffer.from(s, "base64").toString("utf-8");
}

export async function submitToJudge0(
  sourceCode: string,
  language: Language,
  stdin: string,
  timeLimitS: number,
  memoryLimitKb: number,
): Promise<string> {
  const body = {
    source_code: b64(sourceCode),
    language_id: LANGUAGE_IDS[language],
    stdin: b64(stdin),
    cpu_time_limit: timeLimitS,
    memory_limit: memoryLimitKb,
    base64_encoded: true,
  };

  const res = await fetch(`${JUDGE0_URL}/submissions?base64_encoded=true&wait=false`, {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Judge0 submit failed: ${res.status} ${text}`);
  }

  const data = (await res.json()) as Judge0Submission;
  return data.token;
}

export async function getJudge0Result(token: string): Promise<Judge0Result> {
  const res = await fetch(
    `${JUDGE0_URL}/submissions/${token}?base64_encoded=true&fields=token,status,stdout,stderr,compile_output,time,memory`,
    { headers: buildHeaders() },
  );

  if (!res.ok) throw new Error(`Judge0 poll failed: ${res.status}`);

  const raw = (await res.json()) as Judge0Result & {
    stdout: string | null;
    stderr: string | null;
    compile_output: string | null;
  };

  return {
    ...raw,
    stdout: decodeb64(raw.stdout),
    stderr: decodeb64(raw.stderr),
    compile_output: decodeb64(raw.compile_output),
  };
}

export async function pollUntilDone(
  token: string,
  maxWaitMs = 15000,
  intervalMs = 500,
): Promise<Judge0Result> {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    const result = await getJudge0Result(token);
    if (result.status.id > 2) return result; // not queued/processing
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error("Judge0 poll timed out");
}
