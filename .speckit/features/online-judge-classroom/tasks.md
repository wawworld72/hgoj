# Tasks: Online Judge with Google Classroom Integration
> v2 — Next.js 풀스택 + Judge0 셀프호스팅

## Phase 1 — 프로젝트 기반 설정

- [x] T-01 git 브랜치 생성
- [x] T-02 `.speckit/` 문서 작성 (constitution, spec, plan, tasks)
- [ ] T-03 Next.js 14 프로젝트 초기화 (`npx create-next-app`)
- [ ] T-04 Prisma 설정 + schema.prisma 작성
- [ ] T-05 Docker Compose — postgres, judge0 서비스
- [ ] T-06 `.env.local.example` 작성

## Phase 2 — 인증

- [ ] T-07 NextAuth.js v5 설치 + Google Provider 설정
- [ ] T-08 Prisma Adapter 연결 (NextAuth ↔ DB)
- [ ] T-09 로그인/로그아웃 UI 컴포넌트
- [ ] T-10 역할(role) 미들웨어 — teacher/student/admin 접근 제어

## Phase 3 — 문제 관리

- [ ] T-11 Problem CRUD API Routes (`/api/problems`)
- [ ] T-12 TestCase CRUD API Routes (`/api/problems/[slug]/testcases`)
- [ ] T-13 문제 목록 페이지 (`/`)
- [ ] T-14 문제 상세 페이지 (`/problems/[slug]`) + Monaco Editor
- [ ] T-15 교사용 문제 생성 폼 (`/teacher/problems/new`)

## Phase 4 — 채점 (Judge0 연동)

- [ ] T-16 Judge0 셀프호스팅 Docker Compose 설정
- [ ] T-17 Judge0 API 클라이언트 (`lib/judge0.ts`)
- [ ] T-18 제출 API Route (`POST /api/submissions`)
  - Judge0에 각 테스트케이스 제출
  - 결과 polling 후 verdict 계산
  - DB 저장
- [ ] T-19 제출 결과 페이지 (`/submissions/[id]`) — polling UI
- [ ] T-20 제출 내역 API + 페이지

## Phase 5 — Google Classroom 연동

- [ ] T-21 Classroom API 클라이언트 (`lib/classroom.ts`)
  - listCourses, createCoursework, postGrade
- [ ] T-22 과목 목록 API Route (`GET /api/classroom/courses`)
- [ ] T-23 과제 생성 API Route (`POST /api/classroom/assignments`)
  - DB 저장 + Classroom Coursework 생성
- [ ] T-24 과제 목록 페이지 (`/teacher/assignments`)
- [ ] T-25 과제 생성 UI — 과목 선택 → 문제 연결

## Phase 6 — 성적 동기화

- [ ] T-26 성적 동기화 로직 (`lib/gradeSync.ts`)
  - Accepted 시 Classroom API로 점수 전송
  - exponential back-off 재시도 (최대 5회)
- [ ] T-27 GradeSync 상태 API (`GET /api/grades/sync/[submissionId]`)
- [ ] T-28 교사 대시보드 — 실패한 성적 동기화 + 수동 재시도 버튼

## Phase 7 — 대시보드 & 통계

- [ ] T-29 학생 대시보드 (`/dashboard`) — 진행률, 최근 제출
- [ ] T-30 교사 대시보드 (`/teacher`) — 과제별 통계
- [ ] T-31 CSV 다운로드 (`GET /api/problems/[slug]/submissions.csv`)

## Phase 8 — 품질 & 배포

- [ ] T-32 입력 유효성 검사 — Zod 스키마
- [ ] T-33 Rate limiting — 제출 10회/분/유저
- [ ] T-34 단위 테스트 — Judge0 클라이언트, grade sync
- [ ] T-35 E2E 시나리오 — 제출 → 채점 → 성적 동기화
- [ ] T-36 CI — GitHub Actions lint + type-check
- [ ] T-37 README.md 및 환경 설정 가이드
