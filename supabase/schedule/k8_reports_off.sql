-- K8 리포트 자동 발행 끄기. 이미 만든 리포트와 의견은 그대로 남는다. K8을 되돌리기 전에 먼저 실행한다.
begin;
select cron.unschedule('enm-publish-reports');
drop function private.publish_due_reports(timestamptz);
commit;
