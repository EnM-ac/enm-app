-- K4 되돌리기. 이미 제출한 답과 사진은 남는다.
begin;
drop function public.family_homework(text,jsonb);
drop policy family_work_insert on storage.objects;
drop policy family_work_view on storage.objects;
drop policy family_work_remove on storage.objects;
drop function private.family_photo_allowed(text,text);
commit;
