import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import Link from "next/link";

const DIFFICULTY_LABEL: Record<string, string> = {
  easy: "쉬움",
  medium: "보통",
  hard: "어려움",
};

const DIFFICULTY_COLOR: Record<string, string> = {
  easy: "text-green-600 bg-green-50",
  medium: "text-yellow-600 bg-yellow-50",
  hard: "text-red-600 bg-red-50",
};

export default async function HomePage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const isTeacherOrAdmin = session.user.role === "TEACHER" || session.user.role === "ADMIN";

  const problems = await prisma.problem.findMany({
    where: isTeacherOrAdmin ? {} : { isPublished: true },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, title: true, slug: true, difficulty: true, isPublished: true, timeLimitMs: true },
  });

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">문제 목록</h1>
        {isTeacherOrAdmin && (
          <Link
            href="/teacher/problems/new"
            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-blue-700"
          >
            + 문제 출제
          </Link>
        )}
      </div>

      {problems.length === 0 ? (
        <p className="text-gray-500 text-center py-20">아직 문제가 없습니다.</p>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 divide-y divide-gray-100">
          {problems.map((p) => (
            <Link
              key={p.id}
              href={`/problems/${p.slug}`}
              className="flex items-center justify-between px-5 py-4 hover:bg-gray-50 transition"
            >
              <div className="flex items-center gap-3">
                <span className="font-medium text-gray-800">{p.title}</span>
                {!p.isPublished && (
                  <span className="text-xs bg-gray-200 text-gray-500 px-2 py-0.5 rounded">비공개</span>
                )}
              </div>
              <div className="flex items-center gap-3 text-sm text-gray-500">
                <span>{p.timeLimitMs}ms</span>
                <span className={`px-2 py-0.5 rounded text-xs font-medium ${DIFFICULTY_COLOR[p.difficulty] ?? ""}`}>
                  {DIFFICULTY_LABEL[p.difficulty] ?? p.difficulty}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
