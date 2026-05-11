import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import Link from "next/link";

export default async function TeacherPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "TEACHER" && session.user.role !== "ADMIN") redirect("/");

  const [problems, assignments] = await Promise.all([
    prisma.problem.findMany({
      where: { authorId: session.user.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true, slug: true, isPublished: true, difficulty: true, createdAt: true,
        _count: { select: { submissions: true } } },
    }),
    prisma.assignment.findMany({
      where: { createdById: session.user.id },
      orderBy: { createdAt: "desc" },
      include: {
        problem: { select: { title: true, slug: true } },
        _count: { select: { submissions: true } },
        gradeSyncs: { where: { status: "failed" }, select: { id: true } },
      },
    }),
  ]);

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-10">
      {/* Problems */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-gray-800">내 문제</h2>
          <Link href="/teacher/problems/new"
            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-blue-700">
            + 문제 출제
          </Link>
        </div>
        {problems.length === 0 ? (
          <p className="text-gray-400 text-sm">출제한 문제가 없습니다.</p>
        ) : (
          <div className="bg-white rounded-xl border border-gray-200 divide-y">
            {problems.map((p) => (
              <div key={p.id} className="flex items-center justify-between px-5 py-3">
                <div className="flex items-center gap-3">
                  <Link href={`/problems/${p.slug}`} className="font-medium text-blue-600 hover:underline">
                    {p.title}
                  </Link>
                  {!p.isPublished && (
                    <span className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded">비공개</span>
                  )}
                </div>
                <div className="flex items-center gap-4 text-sm text-gray-500">
                  <span>제출 {p._count.submissions}회</span>
                  <Link href={`/teacher/problems/${p.slug}/edit`}
                    className="text-xs text-gray-500 hover:text-blue-600">편집</Link>
                  <Link href="/teacher/assignments/new"
                    className="text-xs text-gray-500 hover:text-blue-600">과제 등록</Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Assignments */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-gray-800">Google Classroom 과제</h2>
          <Link href="/teacher/assignments/new"
            className="bg-green-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-green-700">
            + 과제 등록
          </Link>
        </div>
        {assignments.length === 0 ? (
          <p className="text-gray-400 text-sm">등록된 과제가 없습니다.</p>
        ) : (
          <div className="bg-white rounded-xl border border-gray-200 divide-y">
            {assignments.map((a) => (
              <div key={a.id} className="flex items-center justify-between px-5 py-3">
                <div>
                  <p className="font-medium text-gray-800">{a.problem.title}</p>
                  <p className="text-xs text-gray-500">{a.courseName}</p>
                </div>
                <div className="flex items-center gap-4 text-sm text-gray-500">
                  {a.dueAt && <span>마감: {new Date(a.dueAt).toLocaleDateString("ko-KR")}</span>}
                  <span>제출 {a._count.submissions}회</span>
                  {a.gradeSyncs.length > 0 && (
                    <span className="text-red-500 text-xs font-medium">
                      성적 동기화 실패 {a.gradeSyncs.length}건
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
