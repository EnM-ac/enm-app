-- K12 되돌리기. 수강 기록은 그대로다. 앱은 두 과목 로고(11-3)로 돌아간다.
begin;
drop function public.family_subjects();
commit;
