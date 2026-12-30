-- K2 되돌리기. 학생 로그인 코드와 기기 연결이 지워진다. 학부모 연결은 남는다.
begin;
drop function public.family(text,jsonb);
drop function private.consent_version(), private.consent_items();
drop trigger guardian_links_count_guard on private.guardian_links;
drop function private.guard_guardian_count();
drop function private.family_student(uuid), private.family_consented(uuid);
drop table private.student_devices, private.student_codes;
commit;
