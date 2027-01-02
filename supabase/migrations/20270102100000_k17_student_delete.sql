-- K17 학생 삭제. 운영실에서 잘못 등록했거나 시험용으로 만든 학생을 지운다. K12 뒤에 적용한다. 기존 표와 함수는 바꾸지 않는다.
-- 수업, 숙제, 질문, 코멘트, 리포트 의견, 수납, 상담 기록이 하나라도 있으면 지우지 않는다. 그런 학생은 수강 상태를 '종료'로 둔다.
begin;
set local lock_timeout = '5s';

create function public.office_student_delete(action text, payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor public.staff := private.office_actor();
  sid uuid;
  who public.students;
  enr uuid[];
  devices uuid[];
  label text;
  kept constant text := '수업, 숙제, 수납, 상담 같은 기록이 있는 학생은 삭제할 수 없어요. 정보 수정에서 수강 상태를 종료로 바꿔 주세요.';
begin
  if actor.id is null or actor.role is null or actor.role not in ('owner','ops') then
    raise exception using errcode='42501', message='관리자만 학생을 삭제할 수 있어요.';
  end if;
  if action is distinct from 'student.delete' or jsonb_typeof(payload) is distinct from 'object' then
    raise exception '요청 형식을 확인해 주세요.';
  end if;
  sid := (payload->>'student_id')::uuid;

  -- 예약·출결, 담당 변경과 같은 잠금을 먼저 잡아, 지우는 사이에 새 수업이 잡히지 않게 한다.
  perform pg_advisory_xact_lock(714032601);
  select * into who from public.students where id=sid for update;
  if not found then raise exception '이미 삭제한 학생이에요. 새로고침해 주세요.'; end if;
  if who.revision is distinct from (payload->>'revision')::integer then
    raise exception '학생 정보가 바뀌었어요. 새로고침한 뒤 다시 시도해 주세요.';
  end if;
  perform 1 from public.enrollments where student_id=sid for update;
  enr := array(select id from public.enrollments where student_id=sid);

  -- 학생과 함께 저절로 지워지는 표가 있어 외래 키에만 맡기지 않고 직접 센다.
  if exists(select 1 from public.sessions where student_id=sid or enrollment_id=any(enr))
     or exists(select 1 from public.lesson_credits where enrollment_id=any(enr))
     or exists(select 1 from public.money_entries where student_id=sid or enrollment_id=any(enr))
     or exists(select 1 from public.cs_tickets where student_id=sid)
     or exists(select 1 from private.study_assignments where enrollment_id=any(enr))
     or exists(select 1 from private.study_threads where student_id=sid or enrollment_id=any(enr))
     or exists(select 1 from private.study_comments where enrollment_id=any(enr))
     or exists(select 1 from private.study_reports where student_id=sid and btrim(coalesce(teacher_note,''))<>'') then
    raise exception '%',kept;
  end if;

  select code into label from private.student_profiles where student_id=sid;
  -- 학생 코드로 들어온 익명 계정만 지운다. 학부모 계정은 다른 자녀나 팔로에서도 쓸 수 있어 남긴다.
  devices := array(select u.id from auth.users u join private.student_devices d on d.user_id=u.id
    where d.student_id=sid and u.is_anonymous);

  delete from private.family_push_events where student_id=sid;
  delete from private.study_reports where student_id=sid;
  delete from private.notice_recipients where enrollment_id=any(enr);
  delete from private.lecture_recipients where enrollment_id=any(enr);
  delete from private.office_parent_invites where student_id=sid;
  delete from private.guardian_consents where student_id=sid;
  delete from private.guardian_links where student_id=sid;
  delete from private.study_links where student_id=sid;
  delete from private.student_codes where student_id=sid;
  delete from private.student_devices where student_id=sid;
  delete from private.student_profiles where student_id=sid;
  delete from auth.users where id=any(devices);
  -- 같은 요청을 다시 보낼 때 쓰는 응답 사본에 이름이 남지 않게 한다.
  delete from private.rpc_requests r where position(sid::text in r.response::text)>0;
  delete from public.enrollments where student_id=sid;
  delete from public.students where id=sid;

  insert into public.audit_log(action,entity_id,created_by,details)
    values('office.student_delete',sid,actor.id,jsonb_build_object('code',label));
  return jsonb_build_object('ok',true);
exception
  -- 여기서 모르는 표가 학생을 가리켜도 지우지 않고 멈춘다.
  when foreign_key_violation then raise exception '%',kept;
  when invalid_text_representation or numeric_value_out_of_range then
    raise exception '요청 형식을 확인해 주세요.';
end $$;
revoke all on function public.office_student_delete(text,jsonb) from public, anon, authenticated;
grant execute on function public.office_student_delete(text,jsonb) to authenticated;
commit;
