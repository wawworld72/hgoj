import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { Language } from "@/generated/prisma";
import { submitToJudge0, pollUntilDone, JUDGE0_STATUS } from "@/lib/judge0";
import { syncGradeForSubmission } from "@/lib/gradeSync";

const SubmitSchema = z.object({
  problemId: z.string(),
  assignmentId: z.string().optional(),
  language: z.nativeEnum(Language),
  sourceCode: z.string().min(1).max(65536),
});

function mapJudge0Status(statusId: number): string {
  if (statusId === JUDGE0_STATUS.ACCEPTED) return "ACCEPTED";
  if (statusId === JUDGE0_STATUS.WRONG_ANSWER) return "WRONG_ANSWER";
  if (statusId === JUDGE0_STATUS.TIME_LIMIT_EXCEEDED) return "TIME_LIMIT_EXCEEDED";
  if (statusId === JUDGE0_STATUS.COMPILATION_ERROR) return "COMPILE_ERROR";
  if (statusId === JUDGE0_STATUS.MEMORY_LIMIT_EXCEEDED) return "MEMORY_LIMIT_EXCEEDED";
  if (statusId >= 7 && statusId <= 12) return "RUNTIME_ERROR";
  return "RUNTIME_ERROR";
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const parsed = SubmitSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const { problemId, assignmentId, language, sourceCode } = parsed.data;

  const problem = await prisma.problem.findUnique({
    where: { id: problemId },
    include: { testCases: { orderBy: { ordinal: "asc" } } },
  });
  if (!problem) return NextResponse.json({ error: "Problem not found" }, { status: 404 });

  // Create submission record
  const submission = await prisma.submission.create({
    data: {
      problemId,
      assignmentId,
      userId: session.user.id,
      language,
      sourceCode,
      status: "QUEUED",
      totalCases: problem.testCases.length,
    },
  });

  // Run judge asynchronously (fire and forget for response speed, then update)
  judgeSubmission(submission.id, problem, sourceCode, language).catch(console.error);

  return NextResponse.json(submission, { status: 201 });
}

async function judgeSubmission(
  submissionId: string,
  problem: Awaited<ReturnType<typeof prisma.problem.findUnique>> & { testCases: { input: string; expectedOutput: string; weight: number }[] },
  sourceCode: string,
  language: Language,
) {
  await prisma.submission.update({ where: { id: submissionId }, data: { status: "RUNNING" } });

  const timeLimitS = problem!.timeLimitMs / 1000;
  const memoryLimitKb = problem!.memoryLimitMb * 1024;
  const testCases = problem!.testCases;

  let compileOutput: string | null = null;
  const caseResults: { pass: boolean; status: string; timeMs: number | null; memoryMb: number | null }[] = [];

  let overallStatus = "ACCEPTED";
  let passedCases = 0;
  let totalWeight = testCases.reduce((s, tc) => s + tc.weight, 0);
  let passedWeight = 0;

  for (const tc of testCases) {
    try {
      const token = await submitToJudge0(sourceCode, language, tc.input, timeLimitS, memoryLimitKb);
      const result = await pollUntilDone(token);

      const verdict = mapJudge0Status(result.status.id);
      const pass = verdict === "ACCEPTED";

      if (verdict === "COMPILE_ERROR") {
        compileOutput = result.compile_output;
        overallStatus = "COMPILE_ERROR";
        caseResults.push({ pass: false, status: verdict, timeMs: null, memoryMb: null });
        break; // No point running more test cases
      }

      caseResults.push({
        pass,
        status: verdict,
        timeMs: result.time ? Math.round(parseFloat(result.time) * 1000) : null,
        memoryMb: result.memory ? result.memory / 1024 : null,
      });

      if (pass) {
        passedCases++;
        passedWeight += tc.weight;
      } else if (overallStatus === "ACCEPTED") {
        overallStatus = verdict;
      }
    } catch (err) {
      caseResults.push({ pass: false, status: "RUNTIME_ERROR", timeMs: null, memoryMb: null });
      if (overallStatus === "ACCEPTED") overallStatus = "RUNTIME_ERROR";
    }
  }

  const score = totalWeight > 0 ? (passedWeight / totalWeight) * 100 : 0;

  await prisma.submission.update({
    where: { id: submissionId },
    data: {
      status: overallStatus as Parameters<typeof prisma.submission.update>[0]["data"]["status"],
      verdictDetail: { cases: caseResults },
      score,
      passedCases,
      compileOutput,
      judgedAt: new Date(),
    },
  });

  // Trigger grade sync if accepted and linked to an assignment
  if (overallStatus === "ACCEPTED") {
    syncGradeForSubmission(submissionId).catch(console.error);
  }
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const problemId = searchParams.get("problemId") ?? undefined;
  const page = Math.max(1, Number(searchParams.get("page") ?? 1));

  const submissions = await prisma.submission.findMany({
    where: { userId: session.user.id, ...(problemId ? { problemId } : {}) },
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * 20,
    take: 20,
    select: {
      id: true, problemId: true, language: true, status: true,
      score: true, passedCases: true, totalCases: true, createdAt: true, judgedAt: true,
    },
  });

  return NextResponse.json(submissions);
}
