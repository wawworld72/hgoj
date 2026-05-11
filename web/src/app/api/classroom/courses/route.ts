import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { listCourses } from "@/lib/classroom";

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role !== "TEACHER" && session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Teacher role required" }, { status: 403 });
  }

  const account = await prisma.account.findFirst({
    where: { userId: session.user.id, provider: "google" },
  });
  if (!account?.access_token) {
    return NextResponse.json({ error: "Google account not connected" }, { status: 400 });
  }

  try {
    const courses = await listCourses({
      accessToken: account.access_token,
      refreshToken: account.refresh_token,
    });
    return NextResponse.json(courses);
  } catch (err) {
    return NextResponse.json({ error: `Classroom API error: ${err}` }, { status: 502 });
  }
}
