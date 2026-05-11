import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const TestCaseSchema = z.object({
  input: z.string(),
  expectedOutput: z.string(),
  isSample: z.boolean().default(false),
  weight: z.number().int().min(1).default(1),
  ordinal: z.number().int().min(0).default(0),
});

export async function GET(_req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { slug } = await ctx.params;
  const problem = await prisma.problem.findUnique({ where: { slug } });
  if (!problem) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const isTeacherOrAdmin = session.user.role === "TEACHER" || session.user.role === "ADMIN";
  const testCases = await prisma.testCase.findMany({
    where: {
      problemId: problem.id,
      ...(isTeacherOrAdmin ? {} : { isSample: true }),
    },
    orderBy: { ordinal: "asc" },
  });

  return NextResponse.json(testCases);
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role !== "TEACHER" && session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Teacher role required" }, { status: 403 });
  }

  const { slug } = await ctx.params;
  const problem = await prisma.problem.findUnique({ where: { slug } });
  if (!problem) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await req.json();
  const parsed = TestCaseSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const testCase = await prisma.testCase.create({
    data: { ...parsed.data, problemId: problem.id },
  });

  return NextResponse.json(testCase, { status: 201 });
}
