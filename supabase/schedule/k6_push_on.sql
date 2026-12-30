-- K6 DB에서 알림 깨우기 켜기. 마이그레이션이 아니다. 기태가 허락한 뒤에만 운영 DB에서 직접 실행한다.
-- 켜기 전에는 학생 앱의 제출만 바로 알린다. 출제, 코멘트, 공지, 리포트는 이것을 켜야 바로 알린다.
-- 먼저: K6 적용과 앱 배포, Supabase 대시보드 Database → Extensions에서 pg_net 켜기.
begin;
do $$ begin
  if to_regprocedure('private.family_push_wake()') is null then raise exception 'K6을 먼저 적용해 주세요.'; end if;
  if to_regnamespace('net') is null then raise exception 'pg_net을 먼저 켜 주세요.'; end if;
end $$;
-- 저장이 확정된 뒤에만 요청이 나간다. 앱 서버는 이 요청의 내용을 쓰지 않으므로 비밀 값을 넣지 않는다.
create or replace function private.family_push_wake() returns void
language plpgsql security invoker set search_path = '' as $$
begin
  perform net.http_post(url := 'https://enm-parent.vercel.app/api/push', timeout_milliseconds := 15000);
end $$;
commit;

-- 확인: select status_code,error_msg,created from net._http_response order by created desc limit 10;
-- 204는 정상, 503은 Vercel에 알림 키가 없음, 502는 DB에 등록한 값이 Vercel과 다르거나 DB 오류.
