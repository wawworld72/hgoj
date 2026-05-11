import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import Link from "next/link";

const STATUS_LABEL: Record<string, string> = {
  ACCEPTED: "✅ 정답",
  WRONG_ANSWER: "❌ 오답",
  TIME_LIMIT_EXCEEDED: "⏱ 시간초과",
  MEMORY_LIMIT_EXCEEDED: "💾 메모리초과",
  RUNTIME_ERROR: "💥 런타임오류",
  COMPILE_ERROR: "🔧 컴파일오류",
  RUNNING: "⏳ 채점중",
  QUEUED: "⏳ 대기중",
};

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const submissions = await prisma.submission.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    take: 30,
    include: { problem: { select: { title: true, slug: true } } },
  });

  const accepted = new Set(
    submissions.filter((s) => s.status === "ACCEPTED").map((s) => s.problemId),
  );

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-800 mb-2">내 현황</h1>
      <p className="text-gray-500 text-sm mb-6">
        풀이 완료: <strong>{accepted.size}</strong>문제 / 최근 제출: {submissions.length}건
      </p>

      {submissions.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <p>아직 제출한 코드가 없습니다.</p>
          <Link href="/" className="text-blue-500 hover:underline mt-2 inline-block">
            문제 풀러 가기 →
          </Link>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 divide-y">
          {submissions.map((s) => (
            <div key={s.id} className="flex items-center justify-between px-5 py-3">
              <div>
                <Link href={`/problems/${s.problem.slug}`} className="font-medium text-blue-600 hover:underline">
                  {s.problem.title}
                </Link>
                <p className="text-xs text-gray-400 mt-0.5">
                  {s.language} · {new Date(s.createdAt).toLocaleString("ko-KR")}
                </p>
              </div>
              <div className="text-right text-sm">
                <p>{STATUS_LABEL[s.status] ?? s.status}</p>
                {s.totalCases > 0 && (
                  <p className="text-xs text-gray-400">
                    {s.passedCases}/{s.totalCases} · {Math.round(s.score)}점
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
