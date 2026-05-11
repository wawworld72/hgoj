import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await ctx.params;
  const submission = await prisma.submission.findUnique({ where: { id } });
  if (!submission) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const isOwner = submission.userId === session.user.id;
  const isTeacherOrAdmin = session.user.role === "TEACHER" || session.user.role === "ADMIN";
  if (!isOwner && !isTeacherOrAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Hide source code from non-owners who aren't admin
  const data = isOwner || session.user.role === "ADMIN"
    ? submission
    : { ...submission, sourceCode: null };

  return NextResponse.json(data);
}
