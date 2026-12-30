-- K8 리포트 자동 발행 켜기. 마이그레이션이 아니다. 기태가 허락한 뒤에만 운영 DB에서 직접 실행한다.
-- 먼저: K8 적용, Supabase 대시보드 Integrations에서 Cron(pg_cron) 켜기.
begin;
do $$ begin
  if to_regprocedure('private.publish_reports(date)') is null then raise exception 'K8을 먼저 적용해 주세요.'; end if;
  if to_regnamespace('cron') is null then raise exception 'Cron(pg_cron)을 먼저 켜 주세요.'; end if;
  -- 아래 예약 시각은 UTC 기준이다.
  if coalesce(nullif(current_setting('cron.timezone',true),''),'GMT') not in ('GMT','UTC','Etc/UTC') then
    raise exception '예약 시간대가 UTC가 아니에요: %',current_setting('cron.timezone',true);
  end if;
end $$;

-- 22시가 지난 가장 최근 날을 발행하고, 그 앞 6일 중 통째로 놓친 날을 채운다.
-- 처음 켤 때 과거 리포트를 만들지 않고, 새로 온 학생에게 지난 리포트를 만들지 않는다.
create or replace function private.publish_due_reports(at timestamptz default clock_timestamp())
returns integer language plpgsql security definer set search_path = '' as $$
declare
  latest date := ((at-interval '22 hours') at time zone 'Asia/Seoul')::date;
  made integer := 0;
begin
  for back in reverse 6..0 loop
    if back=0 or (exists(select 1 from private.study_reports r where r.period_end<latest-back)
        and not exists(select 1 from private.study_reports r where r.period_end=latest-back)) then
      made := made+private.publish_reports(latest-back);
    end if;
  end loop;
  return made;
end $$;
revoke all on function private.publish_due_reports(timestamptz) from public, anon, authenticated;

-- 매일 13:30 UTC = 한국 22:30. 일요일도 말일도 아니면 아무것도 만들지 않는다. 다시 실행하면 같은 예약을 고친다.
select cron.schedule('enm-publish-reports','30 13 * * *','select private.publish_due_reports()');
commit;

-- 확인: select jobname,schedule,active from cron.job where jobname='enm-publish-reports';
-- 실행 기록: select d.status,d.return_message,d.start_time from cron.job_run_details d
--   join cron.job j using (jobid) where j.jobname='enm-publish-reports' order by d.start_time desc limit 10;
