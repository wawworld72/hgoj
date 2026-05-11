import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { syncGradeForSubmission } from "@/lib/gradeSync";
import { prisma } from "@/lib/prisma";

export async function POST(_req: NextRequest, ctx: { params: Promise<{ submissionId: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role !== "TEACHER" && session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Teacher role required" }, { status: 403 });
  }

  const { submissionId } = await ctx.params;

  // Reset retry count so it can try again
  await prisma.gradeSync.updateMany({
    where: { submissionId, status: "failed" },
    data: { retries: 0, status: "pending" },
  });

  try {
    await syncGradeForSubmission(submissionId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 502 });
  }
}
