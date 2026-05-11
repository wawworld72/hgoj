"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), { ssr: false });

const LANGUAGE_OPTIONS = [
  { value: "PYTHON3", label: "Python 3" },
  { value: "CPP17", label: "C++ 17" },
  { value: "JAVA17", label: "Java 17" },
  { value: "JAVASCRIPT", label: "JavaScript (Node)" },
];

const LANGUAGE_MONACO: Record<string, string> = {
  PYTHON3: "python",
  CPP17: "cpp",
  JAVA17: "java",
  JAVASCRIPT: "javascript",
};

const STARTER_CODE: Record<string, string> = {
  PYTHON3: "# 여기에 코드를 작성하세요\n",
  CPP17: '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    // 여기에 코드를 작성하세요\n    return 0;\n}\n',
  JAVA17: 'import java.util.*;\n\npublic class solution {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        // 여기에 코드를 작성하세요\n    }\n}\n',
  JAVASCRIPT: "const readline = require('readline');\nconst rl = readline.createInterface({ input: process.stdin });\nconst lines = [];\nrl.on('line', l => lines.push(l));\nrl.on('close', () => {\n    // 여기에 코드를 작성하세요\n});\n",
};

const STATUS_LABEL: Record<string, string> = {
  QUEUED: "대기 중",
  RUNNING: "채점 중...",
  ACCEPTED: "정답 (AC)",
  WRONG_ANSWER: "오답 (WA)",
  TIME_LIMIT_EXCEEDED: "시간 초과 (TLE)",
  MEMORY_LIMIT_EXCEEDED: "메모리 초과 (MLE)",
  RUNTIME_ERROR: "런타임 오류 (RE)",
  COMPILE_ERROR: "컴파일 오류 (CE)",
};

const STATUS_COLOR: Record<string, string> = {
  ACCEPTED: "text-green-600 bg-green-50 border-green-200",
  WRONG_ANSWER: "text-red-600 bg-red-50 border-red-200",
  TIME_LIMIT_EXCEEDED: "text-orange-600 bg-orange-50 border-orange-200",
  MEMORY_LIMIT_EXCEEDED: "text-orange-600 bg-orange-50 border-orange-200",
  RUNTIME_ERROR: "text-red-600 bg-red-50 border-red-200",
  COMPILE_ERROR: "text-purple-600 bg-purple-50 border-purple-200",
  RUNNING: "text-blue-600 bg-blue-50 border-blue-200",
  QUEUED: "text-gray-600 bg-gray-50 border-gray-200",
};

interface Problem {
  id: string;
  title: string;
  descriptionMd: string;
  constraints: string | null;
  exampleInput: string | null;
  exampleOutput: string | null;
  timeLimitMs: number;
  memoryLimitMb: number;
  difficulty: string;
}

interface SubmissionResult {
  id: string;
  status: string;
  score: number;
  passedCases: number;
  totalCases: number;
  compileOutput: string | null;
}

export default function ProblemPage() {
  const params = useParams();
  const slug = params.slug as string;
  const router = useRouter();

  const [problem, setProblem] = useState<Problem | null>(null);
  const [language, setLanguage] = useState("PYTHON3");
  const [code, setCode] = useState(STARTER_CODE["PYTHON3"]);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmissionResult | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    fetch(`/api/problems/${slug}`)
      .then((r) => r.json())
      .then(setProblem);
  }, [slug]);

  useEffect(() => {
    setCode(STARTER_CODE[language] ?? "");
  }, [language]);

  const pollSubmission = (id: string) => {
    pollRef.current = setInterval(async () => {
      const res = await fetch(`/api/submissions/${id}`);
      const data = await res.json();
      setResult(data);
      const terminal = ["ACCEPTED", "WRONG_ANSWER", "TIME_LIMIT_EXCEEDED", "MEMORY_LIMIT_EXCEEDED", "RUNTIME_ERROR", "COMPILE_ERROR"];
      if (terminal.includes(data.status)) {
        clearInterval(pollRef.current!);
        setSubmitting(false);
      }
    }, 1000);
  };

  const handleSubmit = async () => {
    if (!problem) return;
    setSubmitting(true);
    setResult(null);
    if (pollRef.current) clearInterval(pollRef.current);

    const res = await fetch("/api/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ problemId: problem.id, language, sourceCode: code }),
    });

    if (!res.ok) {
      setSubmitting(false);
      return;
    }

    const submission = await res.json();
    setResult(submission);
    pollSubmission(submission.id);
  };

  if (!problem) return <div className="p-8 text-gray-500">로딩 중...</div>;

  return (
    <div className="flex h-[calc(100vh-52px)]">
      {/* Left: Problem description */}
      <div className="w-1/2 overflow-y-auto border-r border-gray-200 bg-white p-6">
        <h1 className="text-2xl font-bold text-gray-800 mb-2">{problem.title}</h1>
        <div className="flex gap-3 text-sm text-gray-500 mb-5">
          <span>시간 제한: {problem.timeLimitMs}ms</span>
          <span>메모리 제한: {problem.memoryLimitMb}MB</span>
        </div>

        <section className="mb-5 prose prose-sm max-w-none">
          <p className="whitespace-pre-wrap text-gray-700">{problem.descriptionMd}</p>
        </section>

        {problem.constraints && (
          <section className="mb-5">
            <h3 className="font-semibold text-gray-700 mb-1">제약 조건</h3>
            <pre className="bg-gray-50 rounded p-3 text-sm whitespace-pre-wrap">{problem.constraints}</pre>
          </section>
        )}

        {(problem.exampleInput || problem.exampleOutput) && (
          <section className="mb-5">
            <h3 className="font-semibold text-gray-700 mb-2">예제</h3>
            <div className="grid grid-cols-2 gap-3">
              {problem.exampleInput && (
                <div>
                  <p className="text-xs text-gray-500 mb-1">입력</p>
                  <pre className="bg-gray-50 rounded p-3 text-sm font-mono">{problem.exampleInput}</pre>
                </div>
              )}
              {problem.exampleOutput && (
                <div>
                  <p className="text-xs text-gray-500 mb-1">출력</p>
                  <pre className="bg-gray-50 rounded p-3 text-sm font-mono">{problem.exampleOutput}</pre>
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Right: Editor + result */}
      <div className="w-1/2 flex flex-col">
        <div className="flex items-center justify-between px-4 py-2 bg-gray-900 border-b border-gray-700">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="bg-gray-800 text-white text-sm rounded px-2 py-1 border border-gray-600"
          >
            {LANGUAGE_OPTIONS.map((l) => (
              <option key={l.value} value={l.value}>{l.label}</option>
            ))}
          </select>
          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm px-4 py-1.5 rounded"
          >
            {submitting ? "채점 중..." : "제출"}
          </button>
        </div>

        <div className="flex-1">
          <MonacoEditor
            height="100%"
            language={LANGUAGE_MONACO[language] ?? "plaintext"}
            value={code}
            onChange={(v) => setCode(v ?? "")}
            theme="vs-dark"
            options={{ fontSize: 14, minimap: { enabled: false }, scrollBeyondLastLine: false }}
          />
        </div>

        {result && (
          <div className={`border-t p-4 text-sm ${STATUS_COLOR[result.status] ?? ""}`}>
            <div className="font-semibold mb-1">{STATUS_LABEL[result.status] ?? result.status}</div>
            {result.totalCases > 0 && (
              <div className="text-xs">
                {result.passedCases} / {result.totalCases} 테스트케이스 통과
                {result.status === "ACCEPTED" && (
                  <span className="ml-2 font-bold">(점수: {Math.round(result.score)}점)</span>
                )}
              </div>
            )}
            {result.compileOutput && (
              <pre className="mt-2 text-xs bg-white/50 rounded p-2 overflow-auto max-h-32">
                {result.compileOutput}
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
