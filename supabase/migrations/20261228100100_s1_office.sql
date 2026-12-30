-- F1 이후. 기존 운영실의 두 관리자와 과목별 승인자는 그대로 둔다.
begin;
alter table public.staff drop constraint staff_role_check;
alter table public.staff add constraint staff_role_check check(role in ('owner','ops','english_lead','teacher'));
alter table public.staff add constraint teacher_subject check (role <> 'teacher' or
  (cardinality(subjects)=1 and subjects[1] is not null and approval_subject is null));
create unique index staff_legacy_roles on public.staff(role) where role in ('english_lead','ops');
drop index public.staff_single_non_owner_role;

create function private.office_actor() returns public.staff
language plpgsql stable security definer set search_path='' as $$
declare a public.staff;
begin
  select * into a from public.staff where id=private.current_staff_id() and active;
  if a.id is null or not private.study_verified(auth.uid()) then
    raise exception '강사 계정이 필요해요.' using errcode='42501';
  end if;
  return a;
end $$;
create function private.office_can(e public.enrollments,a public.staff) returns boolean
language sql immutable set search_path='' as $$
  select coalesce(a.active and e.id is not null and (a.role in ('owner','ops')
    or (e.teacher_id=a.id and e.subject=any(a.subjects))),false)
$$;
revoke all on function private.office_actor(),private.office_can(public.enrollments,public.staff) from public,anon,authenticated;

-- 기존 staff_read 정책은 모든 직원에게 모든 행을 보여 준다. 전담 강사는 제한된 RPC로만 읽는다.
create function private.office_admin() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from public.staff where id=private.current_staff_id() and role in ('owner','ops')
    and active and private.study_verified(auth.uid()))
$$;
revoke all on function private.office_admin() from public,anon;
grant execute on function private.office_admin() to authenticated;
do $$
declare t text;
begin
  foreach t in array array['staff','students','enrollments','sessions','lesson_credits','lesson_journals',
      'makeup_followups','materials','material_versions','money_entries','billing_invoices','billing_payment_links',
      'settings_versions','cs_tickets','cs_notes','audit_log'] loop
    execute format('create policy office_admin_only on public.%I as restrictive for select to authenticated using ((select private.office_admin()))',t);
  end loop;
end $$;

-- Validate legacy teacher email changes with the same dedicated-account rule.
create function private.office_check_legacy_teacher_email(action text,payload jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
if action is distinct from 'staff.assign_email' then return; end if;
if (private.office_actor()).role <> 'owner' then return; end if;
perform 1 from public.staff where id=nullif(payload->>'id','')::uuid and role in ('teacher','english_lead') for update;
if found and nullif(btrim(payload->>'email'),'') is not null and not exists (
select 1 from auth.users u where lower(u.email)=lower(btrim(payload->>'email'))
and private.study_verified(u.id)
and not exists(select 1 from private.guardian_links where user_id=u.id)
and not exists(select 1 from private.study_links where user_id=u.id)
) then
raise exception '인증된 강사 전용 로그인 계정이 필요해요.';
end if;
end $$;
revoke all on function private.office_check_legacy_teacher_email(text,jsonb) from public,anon,authenticated;
do $owners$
declare owner_name name;
begin
for owner_name in select distinct pg_get_userbyid(p.proowner) from pg_proc p where p.oid in (
  to_regprocedure('public.app_mutate(text,jsonb)'),to_regprocedure('public.cs_mutate(text,jsonb)'),
  to_regprocedure('public.billing_mutate(text,jsonb)'),to_regprocedure('public.learning_mutate(text,jsonb)'),
  to_regprocedure('public.followup_mutate(text,jsonb)')) loop
  execute format('grant execute on function private.office_check_legacy_teacher_email(text,jsonb) to %I',owner_name);
  end loop;
  end $owners$;

  -- 기존의 공개 쓰기 경로도 보호한다. 기존 운영실 관리자는 원래 함수를 그대로 이용한다.
do $legacy$
declare r record;
begin
  for r in select * from (values ('app_mutate','mutate'),('cs_mutate','cs_mutate'),
    ('billing_mutate','billing_mutate'),('learning_mutate','learning_mutate'),
    ('followup_mutate','followup_mutate')) as t(api,impl)
  loop
    execute format('revoke execute on function private.%I(text,jsonb) from authenticated,anon,public',r.impl);
    execute format($ddl$
      create or replace function public.%I(action text,payload jsonb) returns jsonb
      language plpgsql security definer set search_path='' as $fn$
      begin
        if not private.office_admin() then raise exception '관리자 전용이에요.' using errcode='42501'; end if;
        perform private.office_check_legacy_teacher_email(action,payload);

        return private.%I(action,payload);
      end $fn$;
    $ddl$,r.api,r.impl);
  end loop;
end $legacy$;

-- 예전 학습실의 담당자 전용 분기는 과목·권한을 검사하지 않는다. 학생/보호자 응답은 유지한다.
do $legacy$
declare r record;
begin
  for r in select * from (values ('study','study_checked'),('lectures','lectures_checked')) as t(api,impl) loop
    if to_regprocedure('private.'||r.impl||'(text,jsonb)') is null then continue; end if;
    execute format('revoke execute on function private.%I(text,jsonb) from authenticated,anon,public',r.impl);
    execute format($ddl$
      create or replace function public.%I(action text,payload jsonb default '{}') returns jsonb
      language plpgsql security definer set search_path='' as $fn$
      begin
        if private.current_staff_id() is not null and not private.office_admin() then
          raise exception '선생님 운영실을 이용해 주세요.' using errcode='42501';
        end if;
        return private.%I(action,payload);
      end $fn$;
    $ddl$,r.api,r.impl);
  end loop;
end $legacy$;

create function private.office_snapshot(a public.staff) returns jsonb
language sql stable set search_path='' as $$
  with enrolled as materialized (select * from public.enrollments e where private.office_can(e,a)),
  visible as (select s.* from public.students s where a.role in ('owner','ops') or exists
    (select from enrolled e where e.student_id=s.id)),
  lessons as (select s.* from public.sessions s join enrolled e on e.id=s.enrollment_id
    where a.role in ('owner','ops') or (s.teacher_id=a.id and s.subject=e.subject)),
  docs as (select m.* from public.materials m where a.role in ('owner','ops') or m.subject=any(a.subjects)),
  profiles as (select s.id,s.name,s.grade,jsonb_build_object('code',coalesce(p.code,''),'class_name',
    coalesce(p.class_name,''),'under_14',p.under_14) as fields from visible s left join private.student_profiles p on p.student_id=s.id)
  select jsonb_build_object(
    'currentStaff',to_jsonb(a),
    'staff',coalesce((select jsonb_agg(to_jsonb(t) order by t.name) from public.staff t
      where t.id=a.id or (a.role in ('owner','ops') and (t.active or t.role='teacher'))),'[]'),
    'students',coalesce((select jsonb_agg((case when a.role in ('owner','ops') then to_jsonb(s)
      else to_jsonb(s)-'guardian_phone'-'guardian_name'-'notes' end)||p.fields order by p.fields->>'code',s.id)
      from visible s join profiles p on s.id=p.id),'[]'),
    'enrollments',coalesce((select jsonb_agg((case when a.role in ('owner','ops') then to_jsonb(e)
      else to_jsonb(e)-'settings_snapshot'-'price_krw'-'billing_unit' end)||p.fields||
      jsonb_build_object('name',p.name,'grade',p.grade) order by e.started_on desc,e.id)
      from enrolled e join profiles p on e.student_id=p.id),'[]'),
    'sessions',coalesce((select jsonb_agg(to_jsonb(s)-'settings_snapshot' order by s.starts_at) from lessons s),'[]'),
    'lesson_credits',coalesce((select jsonb_agg(c) from public.lesson_credits c join enrolled e on e.id=c.enrollment_id),'[]'),
    'lesson_journals',coalesce((select jsonb_agg(j) from public.lesson_journals j join lessons s on s.id=j.session_id),'[]'),
    'makeup_followups',coalesce((select jsonb_agg(f) from public.makeup_followups f join lessons s on s.id=f.session_id),'[]'),
    'materials',coalesce((select jsonb_agg(m order by m.updated_at desc) from docs m),'[]'),
    'material_versions',coalesce((select jsonb_agg(v order by v.version desc) from public.material_versions v join docs m on m.id=v.material_id),'[]')
  ) || case when a.role in ('owner','ops') then jsonb_build_object(
    'settings_versions',coalesce((select jsonb_agg(t order by t.revision desc) from public.settings_versions t),'[]'),
    'money_entries',coalesce((select jsonb_agg(t order by t.created_at desc) from public.money_entries t),'[]'),
    'billing_invoices',coalesce((select jsonb_agg(t order by t.due_on) from public.billing_invoices t),'[]'),
    'billing_payment_links',coalesce((select jsonb_agg(t) from public.billing_payment_links t),'[]'),
    'cs_tickets',coalesce((select jsonb_agg(t order by t.updated_at desc) from public.cs_tickets t),'[]'),
    'cs_notes',coalesce((select jsonb_agg(t order by t.created_at desc) from public.cs_notes t),'[]')
  ) else '{"settings_versions":[],"money_entries":[],"billing_invoices":[],"billing_payment_links":[],"cs_tickets":[],"cs_notes":[]}'::jsonb end
$$;
revoke all on function private.office_snapshot(public.staff) from public,anon,authenticated;

create function public.office_core(action text,payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  a public.staff=private.office_actor();
  admin boolean=a.role in ('owner','ops');
  t public.staff;
  target uuid;
  sub text=case when action<>'cs.ticket.save' then payload->>'subject' end;
  login text=lower(btrim(payload->>'email'));
  u uuid;
  e public.enrollments;
  ses public.sessions;
begin
  if jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>150000 then
    raise exception '요청 형식을 확인해 주세요.';
  end if;
  if sub is not null and (sub not in ('english','math') or (not admin and not (sub=any(a.subjects)))) then
    raise exception '담당 과목을 확인해 주세요.' using errcode='42501';
  end if;
  if action='load' then
    if payload ? 'student_id' and not admin and not exists(select from public.enrollments x
       where x.student_id=(payload->>'student_id')::uuid and private.office_can(x,a)
         and (sub is null or x.subject=sub)) then
      raise exception '담당 학생만 열 수 있어요.' using errcode='42501';
    end if;
    return private.office_snapshot(a);
  end if;
  if action='staff.save' and a.role='owner' then
    if sub is null or nullif(btrim(payload->>'name'),'') is null then raise exception '이름과 담당 과목을 입력해 주세요.'; end if;
    target=nullif(payload->>'id','')::uuid;
    if target is null then
      select id into u from auth.users where lower(email)=login and private.study_verified(id);
      if u is null or exists(select from private.guardian_links where user_id=u)
          or exists(select from private.study_links where user_id=u) then
        raise exception '인증된 강사 전용 로그인 계정이 필요해요.';
      end if;
      insert into public.staff(name,email,role,subjects,active) values(btrim(payload->>'name'),login,'teacher',array[sub],coalesce((payload->>'active')::boolean,true)) returning * into t;
    else
      select * into t from public.staff where id=target and role in ('teacher','english_lead') for update;
      if not found or t.updated_at is distinct from (payload->>'updated_at')::timestamptz then
        raise exception '계정 상태가 변경됐어요. 새로고침해 주세요.';
      end if;
      if exists(select from public.enrollments where teacher_id=t.id and subject<>sub)
         or exists(select from public.sessions where teacher_id=t.id and subject<>sub) then
        raise exception '기존 수업과 과목이 달라요. 별도 강사 계정을 사용해 주세요.';
      end if;
      if coalesce((payload->>'active')::boolean,t.active)=false and (
        exists(select 1 from public.enrollments where teacher_id=t.id and status='active')
        or exists(select 1 from public.sessions where teacher_id=t.id and status='scheduled')
        ) then
        raise exception '담당 수강과 예정 수업을 먼저 정리해 주세요.';
      end if;
      update public.staff set name=btrim(payload->>'name'),role='teacher',subjects=array[sub],
        active=coalesce((payload->>'active')::boolean,t.active) where id=target returning * into t;
    end if;
    insert into public.audit_log(action,entity_id,created_by,details) values(action,t.id,a.id,jsonb_build_object('subject',sub,'active',t.active));
    return jsonb_build_object('id',t.id);
  end if;
  if action in ('session.bulk','session.save','session.attendance','session.makeup','learning.journal.save','learning.makeup.save') then
    if not admin then
      target=nullif(case when action like 'learning.%' then payload->>'session_id' else payload->>'id' end,'')::uuid;
      if target is not null and action<>'session.bulk' then
        select * into ses from public.sessions where id=target and teacher_id=a.id and subject=any(a.subjects) for share;
        select * into e from public.enrollments where id=ses.enrollment_id for share;
      else
        select * into e from public.enrollments where id=(payload->>'enrollment_id')::uuid for share;
      end if;
      if not private.office_can(e,a) then raise exception '담당 수업만 변경할 수 있어요.' using errcode='42501'; end if;
    end if;
    if action like 'learning.%' then return private.learning_mutate(action,payload); end if;
    perform private.mutate(action,payload);
    return '{"ok":true}';
  elsif action in ('material.create','material.revise','material.submit','material.review') then
    if not admin then
      if action='material.revise' then select subject into sub from public.materials where id=(payload->>'id')::uuid;
      elsif action='material.submit' then select m.subject into sub from public.material_versions v join public.materials m on m.id=v.material_id where v.id=(payload->>'id')::uuid;
      end if;
      if sub is null or not sub=any(a.subjects) or action='material.review' then
        raise exception '담당 과목 자료만 변경할 수 있어요.' using errcode='42501';
      end if;
    end if;
    return private.mutate(action,payload);
  elsif admin then
    if action in ('money.post','money.reverse','settings.publish','enrollment.save','student.save') then return private.mutate(action,payload);
    elsif action like 'cs.%' then return private.cs_mutate(action,payload);
    elsif action like 'followup.%' then return private.followup_mutate(action,payload);
    elsif action like 'billing.%' then return private.billing_mutate(action,payload); end if;
  end if;
  raise exception '허용되지 않은 작업이에요.' using errcode='42501';
end $$;
revoke all on function public.office_core(text,jsonb) from public,anon;
grant execute on function public.office_core(text,jsonb) to authenticated;
commit;
