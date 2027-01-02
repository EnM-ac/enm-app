-- K17 되돌리기. 이미 지운 학생은 돌아오지 않는다. 앱의 삭제 버튼은 연결 준비 안내를 보여 준다.
begin;
drop function public.office_student_delete(text,jsonb);
commit;
