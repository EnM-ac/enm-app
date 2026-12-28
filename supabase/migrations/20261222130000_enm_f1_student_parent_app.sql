-- F1 데이터 저장 구조 1차 (학생·학부모 앱)
--
-- 원칙
-- - 추가만 한다. 기존 표·열·제약·정책·함수는 바꾸지 않는다.
-- - 기존 목업과 같은 방식: private 스키마, RLS 켜고 로그인 사용자의 직접 접근은 막는다.
--   읽기·쓰기는 서버 함수(보안 정의자)로만 한다.
-- - 저장 칸 8종 중 5종은 기존 표를 그대로 쓴다(docs/f1-schema.md 대조표).
--   이 파일은 빠진 것만 만든다: 학생 프로필, 보호자 동의, 코멘트, 기간 리포트, 공지.
-- - 되돌리기: supabase/rollback/20261222130000_enm_f1_student_parent_app_down.sql
--
-- 운영 DB 적용은 기태·서준님 확인 뒤에 한다. 미리보기와 운영이 같은 DB를 쓴다.

begin;

-- 1. 학생 프로필: 학생 코드, 닉네임, 반, 만 14세 미만 여부 (S3 등록, K2 표시)
--    public.students를 고치지 않으려고 1:1 표로 둔다.
create table private.student_profiles (
  student_id uuid primary key references public.students(id) on delete cascade,
  code text not null unique check (code ~ '^S[0-9]{2,4}$'),
  nickname text not null default '' check (length(nickname) <= 20),
  class_name text not null default '' check (length(class_name) <= 40),
  under_14 boolean not null,
  created_by uuid not null references public.staff(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. 보호자 동의 기록 (K3). 학부모가 가입하며 자녀 개인정보 수집·이용에 동의한 기록.
--    철회는 행을 지우지 않고 withdrawn_at으로 남긴다.
create table private.guardian_consents (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  guardian_user_id uuid not null references auth.users(id) on delete cascade,
  policy_version text not null check (length(policy_version) between 1 and 40),
  items text[] not null check (cardinality(items) between 1 and 10),
  consented_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  check (withdrawn_at is null or withdrawn_at >= consented_at)
);
create unique index guardian_consents_active
  on private.guardian_consents (student_id, guardian_user_id)
  where withdrawn_at is null;

-- 3. 코멘트 (S4 작성, K7·K8 열람, K6 알림).
--    숙제 한 건의 피드백은 기존 study_assignments.feedback에 있다.
--    이 표는 숙제에 묶이지 않는 코멘트와 여러 번 남기는 코멘트용이다.
create table private.study_comments (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.enrollments(id),
  assignment_id uuid references private.study_assignments(id) on delete cascade,
  author_id uuid not null references public.staff(id),
  body text not null check (length(body) between 1 and 3000 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index study_comments_enrollment on private.study_comments (enrollment_id, created_at desc);

-- 4. 기간 리포트 (K8 생성, S5 한 줄 의견, K8 학부모 화면).
--    기존 lesson_reports는 수업 1회분이라 주간·월간용으로 따로 둔다.
--    D2(12/22): 주간은 일요일, 월간은 말일, 의견이 없어도 발행.
create table private.study_reports (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  period text not null check (period in ('week', 'month')),
  period_start date not null,
  period_end date not null,
  stats jsonb not null default '{}'::jsonb check (jsonb_typeof(stats) = 'object'),
  teacher_note text not null default '' check (length(teacher_note) <= 500),
  note_by uuid references public.staff(id),
  generated_at timestamptz not null default now(),
  published_at timestamptz,
  revision int not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start),
  unique (student_id, period, period_start)
);

-- 5. 공지 (S6 작성, K9 열람, K6 알림).
--    받는 대상: subject가 비어 있으면 전체, 있으면 그 과목 수강생,
--    notice_recipients에 행이 있으면 그 수강만(기존 lecture_recipients와 같은 방식).
create table private.notices (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.staff(id),
  title text not null check (length(title) between 1 and 120 and title ~ '[^[:space:]]'),
  body text not null check (length(body) <= 5000),
  subject text check (subject in ('english', 'math')),
  published_at timestamptz,
  revision int not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table private.notice_recipients (
  notice_id uuid not null references private.notices(id) on delete cascade,
  enrollment_id uuid not null references public.enrollments(id),
  primary key (notice_id, enrollment_id)
);

-- updated_at 자동 갱신 (기존 private.touch_row 사용)
create trigger touch_updated before update on private.student_profiles
  for each row execute function private.touch_row();
create trigger touch_updated before update on private.study_comments
  for each row execute function private.touch_row();
create trigger touch_updated before update on private.study_reports
  for each row execute function private.touch_row();
create trigger touch_updated before update on private.notices
  for each row execute function private.touch_row();

-- 직접 접근 차단 (기존 private 표와 같은 정책)
alter table private.student_profiles enable row level security;
alter table private.guardian_consents enable row level security;
alter table private.study_comments enable row level security;
alter table private.study_reports enable row level security;
alter table private.notices enable row level security;
alter table private.notice_recipients enable row level security;

create policy deny_direct_access on private.student_profiles
  for all to authenticated using (false) with check (false);
create policy deny_direct_access on private.guardian_consents
  for all to authenticated using (false) with check (false);
create policy deny_direct_access on private.study_comments
  for all to authenticated using (false) with check (false);
create policy deny_direct_access on private.study_reports
  for all to authenticated using (false) with check (false);
create policy deny_direct_access on private.notices
  for all to authenticated using (false) with check (false);
create policy deny_direct_access on private.notice_recipients
  for all to authenticated using (false) with check (false);

commit;
