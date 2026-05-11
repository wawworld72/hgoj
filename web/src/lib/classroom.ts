import { google } from "googleapis";

interface TokenInfo {
  accessToken: string;
  refreshToken: string | null;
}

function buildOAuth2Client(tokens: TokenInfo) {
  const client = new google.auth.OAuth2(
    process.env.AUTH_GOOGLE_ID,
    process.env.AUTH_GOOGLE_SECRET,
    `${process.env.AUTH_URL}/api/auth/callback/google`,
  );
  client.setCredentials({
    access_token: tokens.accessToken,
    refresh_token: tokens.refreshToken ?? undefined,
  });
  return client;
}

export async function listCourses(tokens: TokenInfo): Promise<{ id: string; name: string }[]> {
  const auth = buildOAuth2Client(tokens);
  const classroom = google.classroom({ version: "v1", auth });
  const res = await classroom.courses.list({ teacherId: "me", courseStates: ["ACTIVE"] });
  return (res.data.courses ?? []).map((c) => ({ id: c.id!, name: c.name! }));
}

export interface CourseworkOptions {
  courseId: string;
  title: string;
  description: string;
  linkUrl: string;
  dueAt?: Date | null;
  maxPoints: number;
}

export async function createCoursework(
  tokens: TokenInfo,
  opts: CourseworkOptions,
): Promise<string> {
  const auth = buildOAuth2Client(tokens);
  const classroom = google.classroom({ version: "v1", auth });

  const body: Record<string, unknown> = {
    title: opts.title,
    description: opts.description,
    materials: [{ link: { url: opts.linkUrl, title: "문제 열기" } }],
    workType: "ASSIGNMENT",
    state: "PUBLISHED",
    maxPoints: opts.maxPoints,
  };

  if (opts.dueAt) {
    body.dueDate = {
      year: opts.dueAt.getFullYear(),
      month: opts.dueAt.getMonth() + 1,
      day: opts.dueAt.getDate(),
    };
    body.dueTime = {
      hours: opts.dueAt.getHours(),
      minutes: opts.dueAt.getMinutes(),
    };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const res = await classroom.courses.courseWork.create({
    courseId: opts.courseId,
    requestBody: body as any,
  });

  return res.data.id!;
}

export async function postGrade(
  tokens: TokenInfo,
  courseId: string,
  courseworkId: string,
  studentGoogleId: string,
  grade: number,
): Promise<void> {
  const auth = buildOAuth2Client(tokens);
  const classroom = google.classroom({ version: "v1", auth });

  // Find the student's submission
  const listRes = await classroom.courses.courseWork.studentSubmissions.list({
    courseId,
    courseWorkId: courseworkId,
    userId: studentGoogleId,
  });

  const studentSubmissions = listRes.data.studentSubmissions ?? [];
  if (!studentSubmissions.length) {
    throw new Error(`No Classroom submission found for student ${studentGoogleId}`);
  }

  const submissionId = studentSubmissions[0].id!;

  // Post grade
  await classroom.courses.courseWork.studentSubmissions.patch({
    courseId,
    courseWorkId: courseworkId,
    id: submissionId,
    updateMask: "assignedGrade,draftGrade",
    requestBody: { assignedGrade: grade, draftGrade: grade },
  });

  // Return to student so they can see the grade
  await classroom.courses.courseWork.studentSubmissions.return({
    courseId,
    courseWorkId: courseworkId,
    id: submissionId,
    requestBody: {},
  });
}
