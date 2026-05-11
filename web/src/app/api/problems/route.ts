import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const CreateProblemSchema = z.object({
  title: z.string().min(1).max(255),
  descriptionMd: z.string().min(1),
  constraints: z.string().optional(),
  exampleInput: z.string().optional(),
  exampleOutput: z.string().optional(),
  timeLimitMs: z.number().int().min(100).max(10000).default(2000),
  memoryLimitMb: z.number().int().min(16).max(1024).default(256),
  difficulty: z.enum(["easy", "medium", "hard"]).default("medium"),
  isPublished: z.boolean().default(false),
});

function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-|-$/g, "");
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const page = Math.max(1, Number(searchParams.get("page") ?? 1));
  const pageSize = Math.min(50, Math.max(1, Number(searchParams.get("pageSize") ?? 20)));

  const isTeacherOrAdmin = session.user.role === "TEACHER" || session.user.role === "ADMIN";

  const problems = await prisma.problem.findMany({
    where: isTeacherOrAdmin ? {} : { isPublished: true },
    skip: (page - 1) * pageSize,
    take: pageSize,
    orderBy: { createdAt: "desc" },
    select: {
      id: true, title: true, slug: true, difficulty: true,
      isPublished: true, timeLimitMs: true, memoryLimitMb: true,
      createdAt: true, authorId: true,
    },
  });

  return NextResponse.json(problems);
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role !== "TEACHER" && session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Teacher role required" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = CreateProblemSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const data = parsed.data;
  let slug = slugify(data.title);

  // Ensure unique slug
  const existing = await prisma.problem.findMany({ where: { slug: { startsWith: slug } }, select: { slug: true } });
  if (existing.length > 0) {
    slug = `${slug}-${existing.length + 1}`;
  }

  const problem = await prisma.problem.create({
    data: { ...data, slug, authorId: session.user.id },
  });

  return NextResponse.json(problem, { status: 201 });
}
