# Spec: Online Judge with Google Classroom Integration

## Problem Statement
Teachers using Google Classroom have no built-in way to assign, automatically
evaluate, and grade coding exercises. Students must submit code through external
sites and teachers manually record grades. This is slow and error-prone.

## Goals
- Provide a coding judge where teachers post problems and students submit solutions.
- Integrate with Google Classroom so assignments and grades flow automatically.
- Support multiple programming languages in a safe sandbox environment.

---

## User Roles

| Role    | Description |
|---------|-------------|
| Teacher | Creates problems, links them to Classroom assignments, views submissions |
| Student | Browses assigned problems, submits code, views feedback |
| Admin   | Manages users, languages, system configuration |

---

## User Stories

### Authentication
- **US-01** As a user, I can sign in with my Google account so that no separate password is needed.
- **US-02** As a teacher, after sign-in I grant Google Classroom read/write permission so the system can manage my courses.

### Problem Management
- **US-03** As a teacher, I can create a coding problem with title, description, constraints, and example I/O.
- **US-04** As a teacher, I can add/edit hidden test cases (input + expected output) for a problem.
- **US-05** As a teacher, I can set time limit (ms) and memory limit (MB) per problem.
- **US-06** As a teacher, I can publish or unpublish a problem.

### Google Classroom Assignment Linking
- **US-07** As a teacher, I can browse my Google Classroom courses and select one when creating an assignment.
- **US-08** As a teacher, I can link a problem to a Classroom assignment; this creates a Classroom assignment with a deep-link URL.
- **US-09** As a teacher, I can set a due date that syncs to the Classroom assignment.
- **US-10** As a student, when I open the Classroom assignment link I land directly on the problem page (auto-login via OAuth).

### Code Submission & Judging
- **US-11** As a student, I can submit code in Python 3, Java 17, C++17, or JavaScript (Node 20).
- **US-12** After submission, I see a real-time status: Queued → Running → Accepted/Wrong Answer/TLE/MLE/RE/CE.
- **US-13** I can view the diff of my output vs expected for sample test cases (hidden test cases show pass/fail count only).
- **US-14** As a student, I can view all my past submissions for a problem.

### Grade Sync
- **US-15** When a student achieves "Accepted" the system posts a grade to Google Classroom (100/100).
- **US-16** Teachers can configure partial credit: each passing test case adds proportional points.
- **US-17** Grade sync errors are surfaced in the teacher's dashboard with retry option.

### Dashboard & Analytics
- **US-18** As a teacher, I see per-assignment submission stats: attempted, passed, average score.
- **US-19** As a student, I see my progress across all assigned problems.
- **US-20** As a teacher, I can download a CSV of all submissions for a problem.

---

## Acceptance Criteria

| ID    | Criterion |
|-------|-----------|
| AC-01 | OAuth login completes in < 3 s on standard connection |
| AC-02 | Submission result returned in < 10 s for standard problems (1 s TL) |
| AC-03 | Grade synced to Classroom within 30 s of Accepted verdict |
| AC-04 | Sandbox cannot access the internet or host filesystem |
| AC-05 | CE output is shown to the student but hidden test input is never exposed |
| AC-06 | System handles 50 concurrent submissions without queue overflow |

---

## Out of Scope (v1)
- Plagiarism detection
- In-browser code editor with LSP
- Non-Google LMS (Canvas, Moodle)
