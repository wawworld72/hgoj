import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createCoursework } from "@/lib/classroom";
import { z } from "zod";

const CreateAssignmentSchema = z.object({
  problemId: z.string(),
  courseId: z.string(),
  courseName: z.string(),
  dueAt: z.string().datetime().optional(),
  maxScore: z.number().int().min(1).max(100).default(100),
  partialCredit: z.boolean().default(false),
});

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role !== "TEACHER" && session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Teacher role required" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = CreateAssignmentSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const { problemId, courseId, courseName, dueAt, maxScore, partialCredit } = parsed.data;

  const problem = await prisma.problem.findUnique({ where: { id: problemId } });
  if (!problem) return NextResponse.json({ error: "Problem not found" }, { status: 404 });

  const account = await prisma.account.findFirst({
    where: { userId: session.user.id, provider: "google" },
  });
  if (!account?.access_token) {
    return NextResponse.json({ error: "Google account not connected" }, { status: 400 });
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const problemUrl = `${appUrl}/problems/${problem.slug}`;

  let courseworkId: string | undefined;
  try {
    courseworkId = await createCoursework(
      { accessToken: account.access_token, refreshToken: account.refresh_token },
      {
        courseId,
        title: problem.title,
        description: `HGOJ 코딩 문제를 풀어보세요: ${problem.title}`,
        linkUrl: problemUrl,
        dueAt: dueAt ? new Date(dueAt) : null,
        maxPoints: maxScore,
      },
    );
  } catch (err) {
    return NextResponse.json({ error: `Classroom API error: ${err}` }, { status: 502 });
  }

  const assignment = await prisma.assignment.create({
    data: {
      problemId,
      courseId,
      courseworkId,
      courseName,
      dueAt: dueAt ? new Date(dueAt) : null,
      maxScore,
      partialCredit,
      createdById: session.user.id,
    },
  });

  return NextResponse.json(assignment, { status: 201 });
}

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role !== "TEACHER" && session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Teacher role required" }, { status: 403 });
  }

  const assignments = await prisma.assignment.findMany({
    where: { createdById: session.user.id },
    orderBy: { createdAt: "desc" },
    include: { problem: { select: { title: true, slug: true } } },
  });

  return NextResponse.json(assignments);
}
