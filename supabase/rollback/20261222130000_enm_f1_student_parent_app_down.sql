-- F1 마이그레이션 되돌리기 (20261222130000_enm_f1_student_parent_app.sql)
-- 이 파일은 migrations 폴더 밖에 있어 자동으로 실행되지 않는다. 필요할 때 사람이 직접 실행한다.
-- F1이 새로 만든 표 6개만 지운다. 기존 표는 건드리지 않는다.
-- 주의: 이 표들에 쌓인 데이터도 함께 지워진다. Free 요금제라 DB 백업이 없으니,
--       데이터가 생긴 뒤라면 실행 전에 표 내용을 내려받아 둔다.

begin;

drop table if exists private.notice_recipients;
drop table if exists private.notices;
drop table if exists private.study_reports;
drop table if exists private.study_comments;
drop table if exists private.guardian_consents;
drop table if exists private.student_profiles;

commit;
