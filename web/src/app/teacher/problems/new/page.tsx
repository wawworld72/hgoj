"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function NewProblemPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    title: "",
    descriptionMd: "",
    constraints: "",
    exampleInput: "",
    exampleOutput: "",
    timeLimitMs: 2000,
    memoryLimitMb: 256,
    difficulty: "medium",
    isPublished: false,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");

    const res = await fetch("/api/problems", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });

    if (!res.ok) {
      const data = await res.json();
      setError(JSON.stringify(data.error));
      setSaving(false);
      return;
    }

    const problem = await res.json();
    router.push(`/problems/${problem.slug}`);
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-800 mb-6">문제 출제</h1>

      <form onSubmit={handleSubmit} className="space-y-5">
        <Field label="제목">
          <input className={inputCls} value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })} required />
        </Field>

        <Field label="문제 설명 (Markdown 가능)">
          <textarea className={`${inputCls} h-40 font-mono text-sm`} value={form.descriptionMd}
            onChange={(e) => setForm({ ...form, descriptionMd: e.target.value })} required />
        </Field>

        <Field label="제약 조건">
          <textarea className={`${inputCls} h-24 font-mono text-sm`} value={form.constraints}
            onChange={(e) => setForm({ ...form, constraints: e.target.value })} />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="예제 입력">
            <textarea className={`${inputCls} h-24 font-mono text-sm`} value={form.exampleInput}
              onChange={(e) => setForm({ ...form, exampleInput: e.target.value })} />
          </Field>
          <Field label="예제 출력">
            <textarea className={`${inputCls} h-24 font-mono text-sm`} value={form.exampleOutput}
              onChange={(e) => setForm({ ...form, exampleOutput: e.target.value })} />
          </Field>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <Field label="시간 제한 (ms)">
            <input type="number" className={inputCls} value={form.timeLimitMs}
              onChange={(e) => setForm({ ...form, timeLimitMs: Number(e.target.value) })} min={100} max={10000} />
          </Field>
          <Field label="메모리 제한 (MB)">
            <input type="number" className={inputCls} value={form.memoryLimitMb}
              onChange={(e) => setForm({ ...form, memoryLimitMb: Number(e.target.value) })} min={16} max={1024} />
          </Field>
          <Field label="난이도">
            <select className={inputCls} value={form.difficulty}
              onChange={(e) => setForm({ ...form, difficulty: e.target.value })}>
              <option value="easy">쉬움</option>
              <option value="medium">보통</option>
              <option value="hard">어려움</option>
            </select>
          </Field>
        </div>

        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={form.isPublished}
            onChange={(e) => setForm({ ...form, isPublished: e.target.checked })} />
          즉시 공개
        </label>

        {error && <p className="text-red-600 text-sm">{error}</p>}

        <div className="flex gap-3">
          <button type="submit" disabled={saving}
            className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50">
            {saving ? "저장 중..." : "문제 저장"}
          </button>
          <button type="button" onClick={() => router.back()}
            className="border border-gray-300 px-6 py-2 rounded-lg hover:bg-gray-50">
            취소
          </button>
        </div>
      </form>
    </div>
  );
}

const inputCls = "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      {children}
    </div>
  );
}
