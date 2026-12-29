-- K8 되돌리기. 이미 만든 리포트와 선생님 의견은 study_reports에 그대로 남는다.
begin;
drop function public.family_reports();
drop function private.publish_reports(date);
commit;
