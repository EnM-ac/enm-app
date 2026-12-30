-- K6 되돌리기. 저장된 알림 구독이 모두 지워진다. 다시 적용하면 학부모가 앱에서 알림을 다시 켜야 한다.
-- 숙제, 코멘트, 공지, 리포트는 바뀌지 않는다. k6_push_on.sql을 켠 상태에서도 바로 실행할 수 있다.
begin;
set local lock_timeout = '5s';
drop trigger family_push_assign on private.study_assignments;
drop trigger family_push_submit on private.study_assignments;
drop trigger family_push_comment on private.study_comments;
drop trigger family_push_notice on private.notice_recipients;
drop trigger family_push_report on private.study_reports;
drop function public.family_push(text,jsonb);
drop function public.family_push_relay(text,text,text[]);
drop function private.family_push_enrollment();
drop function private.family_push_report();
drop function private.family_push_note(uuid,text);
drop function private.family_push_wake();
drop function private.family_push_targets(uuid);
drop table private.family_push_events;
drop table private.family_push_devices;
drop table private.family_push_config;
commit;
