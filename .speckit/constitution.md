# HGOJ Project Constitution

## Mission
Build an online judge platform that integrates seamlessly with Google Classroom,
enabling teachers to assign coding problems and automatically sync grades.

## Core Principles

1. **Spec-First** — All features begin with a spec before any code is written.
2. **Security by Default** — Code execution is always sandboxed (Docker/isolate).
3. **Education-Centric** — UX decisions favour students and teachers, not competitive hackers.
4. **Classroom Parity** — Google Classroom is a first-class citizen; grades/assignments sync bi-directionally.
5. **Multilingual Execution** — Support Python, Java, C/C++, JavaScript from day one.
6. **Observable** — Every submission, grade sync, and judge run is auditable.

## Non-Goals (v1)
- Real-time collaborative coding
- Custom contest management (future)
- Mobile-native app (responsive web only)

## Quality Gates
- All API endpoints have OpenAPI docs.
- Judge sandbox must not allow network access or filesystem writes outside /tmp.
- Google OAuth tokens are never logged.
- p95 judge latency < 10 s for standard problems.
