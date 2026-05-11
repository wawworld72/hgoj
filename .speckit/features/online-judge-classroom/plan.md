# Plan: Online Judge with Google Classroom Integration
> **v2 — 2026-05-11** (updated after architecture review)

## Architecture Overview

```
┌──────────────────────────────────────────────────────┐
│              Browser (Next.js 14 App Router)          │
│  Monaco Editor │ Problem List │ Dashboard │ Auth      │
└──────────────────────┬───────────────────────────────┘
                       │ HTTPS
┌──────────────────────▼───────────────────────────────┐
│           Next.js API Routes (same process)           │
│  /api/auth  /api/problems  /api/submissions           │
│  /api/classroom  /api/admin  /api/grades              │
│                                                        │
│  NextAuth.js v5 — Google Provider (OAuth2)            │
│  Prisma ORM → PostgreSQL                              │
└───────────┬──────────────────────────────────────────┘
            │ REST
┌───────────▼──────────────────────────────────────────┐
│          Judge0 (self-hosted via Docker Compose)      │
│  POST /submissions  →  GET /submissions/{token}       │
│  Languages: Python3 / C++17 / Java 17 / Node 20      │
└──────────────────────────────────────────────────────┘
            │
     Google Classroom API
```

## Technology Stack

| Layer        | Choice                          | Reason |
|--------------|---------------------------------|--------|
| Frontend     | Next.js 14 (App Router)         | 풀스택 단일 배포 |
| UI           | Tailwind CSS + shadcn/ui        | 접근성 좋은 빠른 컴포넌트 |
| Code Editor  | @monaco-editor/react            | VS Code 경험 |
| Auth         | NextAuth.js v5 (Google Provider)| Google OAuth2 내장, 세션 관리 자동 |
| Backend      | Next.js API Routes (TypeScript) | FastAPI 별도 불필요 |
| ORM          | Prisma + @prisma/client         | 타입세이프 DB 접근 |
| Database     | PostgreSQL 16                   | 관계형, 마이그레이션 |
| Judge        | Judge0 (셀프호스팅, Docker)       | 검증된 샌드박스, REST API |
| Classroom    | googleapis (Node.js)            | 공식 Google SDK |
| Deployment   | Docker Compose (dev), Vercel+DB (prod) | |

## Prisma Data Models

```prisma
model User {
  id              String   @id @default(cuid())
  googleId        String   @unique
  email           String   @unique
  name            String
  avatarUrl       String?
  role            Role     @default(STUDENT)
  accessToken     String?
  refreshToken    String?
  tokenExpiry     DateTime?
  createdAt       DateTime @default(now())

  problems        Problem[]
  submissions     Submission[]
  assignments     Assignment[]   @relation("AssignmentCreator")
  gradeSyncs      GradeSync[]
}

enum Role { STUDENT TEACHER ADMIN }

model Problem {
  id              String   @id @default(cuid())
  title           String
  slug            String   @unique
  descriptionMd   String
  constraints     String?
  exampleInput    String?
  exampleOutput   String?
  timeLimitMs     Int      @default(2000)
  memoryLimitMb   Int      @default(256)
  difficulty      String   @default("medium")
  isPublished     Boolean  @default(false)
  authorId        String
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  author          User     @relation(fields: [authorId], references: [id])
  testCases       TestCase[]
  submissions     Submission[]
  assignments     Assignment[]
}

model TestCase {
  id              String   @id @default(cuid())
  problemId       String
  input           String
  expectedOutput  String
  isSample        Boolean  @default(false)
  weight          Int      @default(1)
  ordinal         Int      @default(0)
  problem         Problem  @relation(fields: [problemId], references: [id], onDelete: Cascade)
}

model Assignment {
  id                    String   @id @default(cuid())
  problemId             String
  courseId              String
  courseworkId          String?
  courseName            String
  dueAt                 DateTime?
  maxScore              Float    @default(100)
  partialCredit         Boolean  @default(false)
  createdById           String
  createdAt             DateTime @default(now())

  problem               Problem  @relation(fields: [problemId], references: [id])
  createdBy             User     @relation("AssignmentCreator", fields: [createdById], references: [id])
  submissions           Submission[]
  gradeSyncs            GradeSync[]
}

model Submission {
  id              String           @id @default(cuid())
  problemId       String
  assignmentId    String?
  userId          String
  language        Language
  sourceCode      String
  status          SubmissionStatus @default(QUEUED)
  judge0Token     String?
  verdictDetail   Json?
  score           Float            @default(0)
  passedCases     Int              @default(0)
  totalCases      Int              @default(0)
  compileOutput   String?
  createdAt       DateTime         @default(now())
  judgedAt        DateTime?

  problem         Problem    @relation(fields: [problemId], references: [id])
  user            User       @relation(fields: [userId], references: [id])
  assignment      Assignment? @relation(fields: [assignmentId], references: [id])
  gradeSyncs      GradeSync[]
}

enum Language { PYTHON3 CPP17 JAVA17 JAVASCRIPT }

enum SubmissionStatus {
  QUEUED RUNNING ACCEPTED WRONG_ANSWER
  TIME_LIMIT_EXCEEDED MEMORY_LIMIT_EXCEEDED
  RUNTIME_ERROR COMPILE_ERROR
}

model GradeSync {
  id               String   @id @default(cuid())
  submissionId     String
  assignmentId     String
  userId           String
  status           String   @default("pending")
  classroomResponse Json?
  retries          Int      @default(0)
  lastAttemptAt    DateTime?
  createdAt        DateTime @default(now())

  submission       Submission @relation(fields: [submissionId], references: [id])
  assignment       Assignment @relation(fields: [assignmentId], references: [id])
  user             User       @relation(fields: [userId], references: [id])
}
```

## Judge0 Integration

Judge0 REST API (self-hosted at `http://judge0:2358`):

```
POST /submissions?base64_encoded=true&wait=false
Body: { source_code, language_id, stdin, cpu_time_limit, memory_limit }
→ Returns: { token }

GET /submissions/{token}?base64_encoded=true&fields=status,stdout,stderr,compile_output,time,memory
→ Returns: { status: { id, description }, stdout, stderr, compile_output, time, memory }
```

Judge0 Language IDs:
- Python 3 (3.11) → `71`
- C++ (GCC 17) → `54`
- Java (OpenJDK 17) → `62`
- JavaScript (Node 18) → `93`

## API Routes

### Auth (NextAuth.js handles automatically)
- `GET/POST /api/auth/[...nextauth]`

### Problems
- `GET /api/problems` — list (published for students, all for teachers)
- `POST /api/problems` — create (teacher)
- `GET /api/problems/[slug]`
- `PATCH /api/problems/[slug]`
- `POST /api/problems/[slug]/testcases`
- `GET /api/problems/[slug]/testcases`

### Submissions
- `POST /api/submissions` — submit → send to Judge0 → poll → save verdict
- `GET /api/submissions/[id]` — poll status
- `GET /api/submissions` — history

### Classroom
- `GET /api/classroom/courses` — list teacher's courses
- `POST /api/classroom/assignments` — create OJ assignment + Classroom coursework
- `GET /api/classroom/assignments`
- `POST /api/grades/sync/[submissionId]` — manual grade sync

## Frontend Pages

| Route | Description |
|-------|-------------|
| `/` | Problem list |
| `/problems/[slug]` | Problem + Monaco editor + submit |
| `/submissions/[id]` | Result with live polling |
| `/dashboard` | Student progress |
| `/teacher` | Teacher overview |
| `/teacher/problems/new` | Create problem |
| `/teacher/assignments/new` | Link to Classroom |
| `/admin` | Admin panel |

## Security
- NextAuth handles CSRF automatically
- Judge0 자체 샌드박스 (cgroup, seccomp, namespace isolation)
- Judge0는 내부 Docker network만 접근 (외부 노출 X)
- Google tokens은 NextAuth encrypted JWT or DB session에 저장
- API routes는 `getServerSession()` 으로 인증 확인
