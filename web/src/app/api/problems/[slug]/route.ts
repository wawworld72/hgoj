import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const UpdateProblemSchema = z.object({
  title: z.string().min(1).max(255).optional(),
  descriptionMd: z.string().min(1).optional(),
  constraints: z.string().optional(),
  exampleInput: z.string().optional(),
  exampleOutput: z.string().optional(),
  timeLimitMs: z.number().int().min(100).max(10000).optional(),
  memoryLimitMb: z.number().int().min(16).max(1024).optional(),
  difficulty: z.enum(["easy", "medium", "hard"]).optional(),
  isPublished: z.boolean().optional(),
});

export async function GET(_req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { slug } = await ctx.params;
  const problem = await prisma.problem.findUnique({ where: { slug } });
  if (!problem) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const isTeacherOrAdmin = session.user.role === "TEACHER" || session.user.role === "ADMIN";
  if (!problem.isPublished && !isTeacherOrAdmin) {
    return NextResponse.json({ error: "Not published" }, { status: 403 });
  }

  return NextResponse.json(problem);
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role !== "TEACHER" && session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Teacher role required" }, { status: 403 });
  }

  const { slug } = await ctx.params;
  const problem = await prisma.problem.findUnique({ where: { slug } });
  if (!problem) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (problem.authorId !== session.user.id && session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Not the problem owner" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = UpdateProblemSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const updated = await prisma.problem.update({ where: { slug }, data: parsed.data });
  return NextResponse.json(updated);
}
