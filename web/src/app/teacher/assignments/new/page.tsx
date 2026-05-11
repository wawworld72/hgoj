"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface Course { id: string; name: string }
interface Problem { id: string; title: string; slug: string }

export default function NewAssignmentPage() {
  const router = useRouter();
  const [courses, setCourses] = useState<Course[]>([]);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [form, setForm] = useState({
    problemId: "",
    courseId: "",
    courseName: "",
    dueAt: "",
    maxScore: 100,
    partialCredit: false,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/classroom/courses").then((r) => r.json()).then(setCourses).catch(() => {});
    fetch("/api/problems").then((r) => r.json()).then(setProblems).catch(() => {});
  }, []);

  const handleCourseChange = (id: string) => {
    const course = courses.find((c) => c.id === id);
    setForm({ ...form, courseId: id, courseName: course?.name ?? "" });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");

    const res = await fetch("/api/classroom/assignments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        dueAt: form.dueAt ? new Date(form.dueAt).toISOString() : undefined,
      }),
    });

    if (!res.ok) {
      const data = await res.json();
      setError(data.error ?? "오류가 발생했습니다.");
      setSaving(false);
      return;
    }

    router.push("/teacher");
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-800 mb-6">Google Classroom 과제 등록</h1>

      <form onSubmit={handleSubmit} className="space-y-5">
        <Field label="문제 선택">
          <select className={inputCls} value={form.problemId}
            onChange={(e) => setForm({ ...form, problemId: e.target.value })} required>
            <option value="">-- 문제 선택 --</option>
            {problems.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
        </Field>

        <Field label="Classroom 과목">
          {courses.length === 0 ? (
            <p className="text-sm text-yellow-600 bg-yellow-50 p-3 rounded">
              Google Classroom 과목을 불러올 수 없습니다. Google 계정 권한을 확인해주세요.
            </p>
          ) : (
            <select className={inputCls} value={form.courseId}
              onChange={(e) => handleCourseChange(e.target.value)} required>
              <option value="">-- 과목 선택 --</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          )}
        </Field>

        <Field label="마감일 (선택)">
          <input type="datetime-local" className={inputCls} value={form.dueAt}
            onChange={(e) => setForm({ ...form, dueAt: e.target.value })} />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="최고 점수">
            <input type="number" className={inputCls} value={form.maxScore}
              onChange={(e) => setForm({ ...form, maxScore: Number(e.target.value) })} min={1} max={100} />
          </Field>
        </div>

        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={form.partialCredit}
            onChange={(e) => setForm({ ...form, partialCredit: e.target.checked })} />
          부분 점수 허용 (테스트케이스 비율로 점수 계산)
        </label>

        {error && <p className="text-red-600 text-sm bg-red-50 p-3 rounded">{error}</p>}

        <div className="flex gap-3">
          <button type="submit" disabled={saving}
            className="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700 disabled:opacity-50">
            {saving ? "등록 중..." : "Classroom에 과제 등록"}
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
