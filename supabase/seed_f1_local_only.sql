-- F1 가짜 데이터 (로컬 DB 전용 — 운영 DB에서 실행하지 않는다. 미리보기와 운영이 같은 DB다.)
-- 이름 칸은 가상의 이름만, 전화번호 칸은 비워 둔다. 학생은 학생 코드(S01 형식)로만 구분한다.
-- 로컬 DB에 목업과 같은 기존 표(staff, students, enrollments, private.study_assignments)가 있다는 전제다.

begin;

insert into public.staff (id, name, email, role, subjects, active)
values ('00000000-0000-4000-8000-000000000001', '테스트관리자', 'owner@example.test', 'owner', array['english','math'], true);

insert into public.students (id, name, grade, guardian_name, guardian_phone, mode, status, notes, revision, created_by)
values
  ('00000000-0000-4000-8000-000000000101', '테스트학생1', '중2', '테스트보호자1', '', 'offline', 'active', '', 1, '00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000102', '테스트학생2', '고1', '테스트보호자2', '', 'online', 'active', '', 1, '00000000-0000-4000-8000-000000000001');

insert into private.student_profiles (student_id, code, nickname, class_name, under_14, created_by)
values
  ('00000000-0000-4000-8000-000000000101', 'S01', '별빛', '중등A', true, '00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000102', 'S02', '파도', '고등B', false, '00000000-0000-4000-8000-000000000001');

insert into private.notices (id, author_id, title, body, subject, published_at)
values ('00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000001', '테스트 공지', '1월 첫 주 수업 안내(가짜 데이터)', null, now());

insert into private.study_reports (student_id, period, period_start, period_end, stats, published_at)
values ('00000000-0000-4000-8000-000000000101', 'week', date '2027-01-04', date '2027-01-10',
        '{"assigned": 3, "submitted": 2, "submit_rate": 0.67, "avg_score": 82}'::jsonb, now());

commit;
