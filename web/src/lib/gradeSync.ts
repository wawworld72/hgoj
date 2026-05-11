import { prisma } from "./prisma";
import { postGrade } from "./classroom";

const MAX_RETRIES = 5;

export async function syncGradeForSubmission(submissionId: string): Promise<void> {
  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: {
      assignment: true,
      user: { include: { accounts: { where: { provider: "google" } } } },
    },
  });

  if (!submission?.assignment) return;
  if (submission.status !== "ACCEPTED") return;

  const googleAccount = submission.user.accounts[0];
  if (!googleAccount) {
    console.error(`No Google account for user ${submission.userId}`);
    return;
  }

  // Upsert GradeSync record
  const gradeSync = await prisma.gradeSync.upsert({
    where: { submissionId_assignmentId: { submissionId, assignmentId: submission.assignmentId! } },
    create: {
      submissionId,
      assignmentId: submission.assignmentId!,
      userId: submission.userId,
      status: "pending",
    },
    update: {},
  });

  if (gradeSync.status === "synced") return;
  if (gradeSync.retries >= MAX_RETRIES) return;

  // Calculate grade
  const grade = submission.assignment.partialCredit
    ? Math.round(submission.score * submission.assignment.maxScore) / 100
    : submission.assignment.maxScore;

  const studentGoogleId = googleAccount.providerAccountId;

  try {
    await postGrade(
      {
        accessToken: googleAccount.access_token!,
        refreshToken: googleAccount.refresh_token,
      },
      submission.assignment.courseId,
      submission.assignment.courseworkId!,
      studentGoogleId,
      grade,
    );

    await prisma.gradeSync.update({
      where: { id: gradeSync.id },
      data: { status: "synced", lastAttemptAt: new Date() },
    });
  } catch (err) {
    const retries = gradeSync.retries + 1;
    await prisma.gradeSync.update({
      where: { id: gradeSync.id },
      data: {
        status: retries >= MAX_RETRIES ? "failed" : "pending",
        retries,
        lastAttemptAt: new Date(),
        classroomResponse: { error: String(err) },
      },
    });
    throw err;
  }
}
