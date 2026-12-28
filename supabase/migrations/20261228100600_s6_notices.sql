-- S6. 한 공지의 모든 대상 수강을 발행 시점에 고정한다.
-- K9는 게시 시각과 수강별 수신 행을 함께 확인한다. 과목만으로 수신자를 넓히지 않는다.
begin;
create function public.office_notices(action text,payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor public.staff := private.office_actor();
  admin boolean := actor.role in ('owner','ops');
  send_to text := payload->>'target';
  sub text := payload->>'subject';
  class_label text := nullif(btrim(payload->>'class_name'),'');
  target_student uuid;
  notice_id_new uuid;
  recipient_count integer;
  request_uuid uuid;
  previous private.rpc_requests;
  fingerprint text;
  response jsonb;
begin
  if action='list' then
    -- 현재 담당 범위를 벗어난 수신자가 하나라도 있으면 강사 목록에서 제외한다.
    return coalesce((select jsonb_agg(jsonb_build_object(
      'id',n.id,'title',n.title,'body',n.body,'subject',n.subject,'published_at',n.published_at,
      'count',recipients.total) order by n.published_at desc,n.id)
      from private.notices n
      cross join lateral (
        select count(distinct e.student_id) as total, bool_and(private.office_can(e,actor)) as allowed
        from private.notice_recipients r join public.enrollments e on e.id=r.enrollment_id
        where r.notice_id=n.id
      ) recipients
      where n.published_at<=clock_timestamp()
        and (admin or (n.subject=any(actor.subjects) and recipients.allowed))), '[]'::jsonb);
  end if;

  if action is distinct from 'publish' or send_to is null or send_to not in ('all','subject','class','student')
    or jsonb_typeof(payload->'title') is distinct from 'string'
    or jsonb_typeof(payload->'body') is distinct from 'string'
    or payload->>'title' !~ '[^[:space:]]' or length(payload->>'title')>120
    or payload->>'body' !~ '[^[:space:]]' or length(payload->>'body')>5000 then
    raise exception '공지 대상과 제목, 내용을 확인해 주세요.';
  end if;
  if (send_to='all' and (not admin or sub is not null))
    or (send_to<>'all' and (sub is null or sub not in ('math','english') or
        not (admin or coalesce(sub=any(actor.subjects),false)))) then
    raise exception using errcode='42501',message='담당 과목에만 공지할 수 있어요.';
  end if;
  target_student := nullif(payload->>'student_id','')::uuid;
  if (send_to='student')<>(target_student is not null) or (send_to='class')<>(class_label is not null)
     or length(class_label)>40 then
    raise exception '받는 학생이나 반을 다시 선택해 주세요.';
  end if;

  -- 저장 직후 연결이 끊어져 같은 요청을 재전송하더라도 공지와 알림 이벤트는 한 번만 만든다.
  request_uuid := (payload->>'request_id')::uuid;
  if request_uuid is not null then
    perform pg_advisory_xact_lock(hashtextextended(actor.id::text || request_uuid::text,0));
    fingerprint := encode(sha256(convert_to(payload::text,'UTF8')),'hex');
    select * into previous from private.rpc_requests where staff_id=actor.id and id=request_uuid;
    if found then
      if previous.action<>'office.notice_publish' or previous.payload_hash<>fingerprint then
        raise exception '이미 다른 요청에 사용한 번호예요. 새로고침해 주세요.';
      end if;
      return previous.response;
    end if;
  end if;

  insert into private.notices(author_id,title,body,subject,published_at)
    values(actor.id,btrim(payload->>'title'),btrim(payload->>'body'),sub,clock_timestamp())
    returning id into notice_id_new;
  -- 선택된 반·개인·과목과 강사 권한의 교집합만 저장한다. 입력으로 수신자 배열은 받지 않는다.
  insert into private.notice_recipients(notice_id,enrollment_id)
    select notice_id_new,e.id from public.enrollments e
    join public.students s on s.id=e.student_id
    where s.status='active' and e.status='active' and private.office_can(e,actor)
      and (send_to='all' or e.subject=sub)
      and (send_to<>'student' or e.student_id=target_student)
      and (send_to<>'class' or exists(select 1 from private.student_profiles p
        where p.student_id=e.student_id and p.class_name=class_label))
    order by e.id for share of s,e;
  -- 둘 다 수강하는 학생은 수강 행 두 건을 받지만 발행 인원은 한 명이다.
  select count(distinct e.student_id) into recipient_count from private.notice_recipients r
    join public.enrollments e on e.id=r.enrollment_id where r.notice_id=notice_id_new;
  if recipient_count=0 then
    raise exception using errcode='42501',message='공지할 수 있는 수강생이 없어요. 대상을 확인해 주세요.';
  end if;
  insert into public.audit_log(action,entity_id,created_by,details)
    values('office.notice_publish',notice_id_new,actor.id,jsonb_build_object('target',send_to,'count',recipient_count));
  response := jsonb_build_object('count',recipient_count);
  if request_uuid is not null then
    insert into private.rpc_requests(id,staff_id,action,payload_hash,response)
      values(request_uuid,actor.id,'office.notice_publish',fingerprint,response);
  end if;
  return response;
exception when invalid_text_representation then
  raise exception '공지 대상 정보를 확인해 주세요.';
end $$;
revoke all on function public.office_notices(text,jsonb) from public,anon,authenticated;
grant execute on function public.office_notices(text,jsonb) to authenticated;
commit;
