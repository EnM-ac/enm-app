-- K6 DB에서 알림 깨우기 끄기. 학생 앱의 제출 알림은 계속 나간다.
begin;
create or replace function private.family_push_wake() returns void
language plpgsql security invoker set search_path = '' as $$ begin end $$;
commit;
