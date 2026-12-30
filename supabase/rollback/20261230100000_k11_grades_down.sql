-- K11 되돌리기. 학년 값은 그대로다. 앱은 중학생 화면과 중·고등 리포트로 돌아간다.
begin;
drop function public.family_grades();
commit;
