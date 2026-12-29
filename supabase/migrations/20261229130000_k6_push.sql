-- K6. 학부모 알림. K8 뒤에 적용한다. 새 표 3개, 함수, 트리거 5개만 더하고 기존 표의 열과 함수는 바꾸지 않는다.
-- 기존 study_devices는 선생님·study_links 계정만 쓰고 운영 앱이 자기 키로 발송한다. 섞으면 발송이 실패해 따로 둔다.
-- 흐름: 표에 저장됨 → 트리거가 대기열에 넣음 → 앱 서버(/api/push)가 꺼내면서 받을 기기를 정하고 보냄.
begin;
set local lock_timeout = '5s';

-- 앱 서버만 아는 값의 해시. 원래 값은 DB에 두지 않는다. 행이 없으면 아무도 대기열을 꺼낼 수 없다.
create table private.family_push_config (
  singleton boolean primary key default true check (singleton),
  token_sha256 text not null check (token_sha256 ~ '^[0-9a-f]{64}$')
);
-- 계정·기기별 구독. 로그아웃하면 세션과 함께 지워진다.
create table private.family_push_devices (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references auth.sessions(id) on delete cascade,
  keys jsonb not null,
  updated_at timestamptz not null default clock_timestamp()
);
create index family_push_devices_user on private.family_push_devices(user_id);
create index family_push_devices_session on private.family_push_devices(session_id);
-- 아직 보내지 않은 알림. 꺼내면 지운다. 원래 저장을 기다리게 하지 않도록 students를 참조하지 않는다.
create table private.family_push_events (
  id bigint generated always as identity primary key,
  student_id uuid not null,
  kind text not null check (kind in ('submit','assign','comment','notice','report')),
  created_at timestamptz not null default clock_timestamp()
);
alter table private.family_push_config enable row level security;
alter table private.family_push_devices enable row level security;
alter table private.family_push_events enable row level security;
revoke all on private.family_push_config,private.family_push_devices,private.family_push_events from public,anon,authenticated;
create policy deny_direct_access on private.family_push_config for all to authenticated using (false) with check (false);
create policy deny_direct_access on private.family_push_devices for all to authenticated using (false) with check (false);
create policy deny_direct_access on private.family_push_events for all to authenticated using (false) with check (false);

-- 이 학생의 소식을 받을 기기. 조건은 family_status와 같다.
create function private.family_push_targets(p_student uuid) returns setof private.family_push_devices
language sql stable security invoker set search_path = '' as $$
  select d.* from private.guardian_links g
  join public.students s on s.id=g.student_id and s.status='active'
  join private.family_push_devices d on d.user_id=g.user_id
  where g.student_id=p_student and private.study_verified(g.user_id) and private.family_consented(s.id)
$$;

-- 앱 서버를 깨우는 자리. 지금은 아무 일도 하지 않는다. supabase/schedule/k6_push_on.sql이 채운다.
create function private.family_push_wake() returns void
language plpgsql security invoker set search_path = '' as $$ begin end $$;

-- 받을 기기가 있을 때만 대기열에 넣는다. 여기서 난 오류는 삼켜서 숙제·공지·리포트 저장을 막지 않는다.
create function private.family_push_note(p_student uuid,p_kind text) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if not exists(select 1 from private.family_push_targets(p_student)) then return; end if;
  insert into private.family_push_events(student_id,kind) values(p_student,p_kind);
  -- 한 번에 여러 명을 저장해도 한 번만 깨운다. 값은 이 트랜잭션 안에서만 남는다.
  if current_setting('family_push.woken',true) is distinct from 'yes' then
    perform set_config('family_push.woken','yes',true);
    perform private.family_push_wake();
  end if;
exception when others then
  raise warning '학부모 알림을 준비하지 못함: %',sqlstate;
end $$;

-- 수강으로 학생을 찾는 표 3개가 함께 쓴다. 첫 인자는 알림 종류다.
create function private.family_push_enrollment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.family_push_note(e.student_id,tg_argv[0]) from public.enrollments e where e.id=new.enrollment_id;
  return null;
exception when others then
  raise warning '학부모 알림을 준비하지 못함: %',sqlstate;
  return null;
end $$;
create function private.family_push_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.family_push_note(new.student_id,'report');
  return null;
exception when others then
  raise warning '학부모 알림을 준비하지 못함: %',sqlstate;
  return null;
end $$;
revoke all on function private.family_push_targets(uuid),private.family_push_wake(),private.family_push_note(uuid,text),
  private.family_push_enrollment(),private.family_push_report() from public,anon,authenticated;

create trigger family_push_assign after insert on private.study_assignments
  for each row when (new.submitted_at is null) execute function private.family_push_enrollment('assign');
-- 처음 낼 때만 알린다. 사진을 바꿔 내도 다시 울리지 않는다.
create trigger family_push_submit after update of submitted_at on private.study_assignments
  for each row when (old.submitted_at is null and new.submitted_at is not null)
  execute function private.family_push_enrollment('submit');
create trigger family_push_comment after insert on private.study_comments
  for each row when (new.assignment_id is not null) execute function private.family_push_enrollment('comment');
-- 공지는 받는 수강이 정해지는 순간에 알린다. S6은 게시 시각을 먼저 저장한다.
create trigger family_push_notice after insert on private.notice_recipients
  for each row execute function private.family_push_enrollment('notice');
create trigger family_push_report after insert on private.study_reports
  for each row when (new.published_at is not null) execute function private.family_push_report();

-- 학부모가 자기 기기를 등록·확인·해제한다. 다른 기기나 계정의 구독은 알려 주지 않는다.
create function public.family_push(action text,payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  sid uuid := (auth.jwt()->>'session_id')::uuid;
  device text := payload->>'endpoint';
  secret jsonb := payload->'keys';
begin
  if not private.study_verified(me) or not exists(select 1 from auth.sessions s where s.id=sid and s.user_id=me) then
    raise exception '학부모 계정으로 다시 로그인해 주세요.';
  end if;
  if device is null or length(device)>2048 or octet_length(payload::text)>4096 then
    raise exception '요청 형식을 확인해 주세요.';
  end if;

  if action='status' then
    return to_jsonb(exists(select 1 from private.family_push_devices d
      where d.endpoint=device and d.user_id=me and d.session_id=sid));
  elsif action='unsubscribe' then
    delete from private.family_push_devices d where d.endpoint=device and d.user_id=me;
    return 'true';
  elsif action='subscribe' then
    if not exists(select 1 from private.guardian_links g where g.user_id=me) then
      raise exception '자녀와 연결된 학부모 계정만 알림을 받을 수 있어요.';
    end if;
    -- 앱 서버가 이 주소로 요청을 보낸다. 브라우저 회사의 푸시 주소만 받는다.
    if device !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)/[!-~]+$'
        or device ~ '[#\\]' then
      raise exception '이 브라우저에서는 알림을 켤 수 없어요. 아이폰은 Safari, 갤럭시는 Chrome으로 설치해 주세요.';
    end if;
    if coalesce(secret->>'p256dh','') !~ '^[A-Za-z0-9_-]{87}$' or coalesce(secret->>'auth','') !~ '^[A-Za-z0-9_-]{22}$' then
      raise exception '요청 형식을 확인해 주세요.';
    end if;
    -- 같은 기기에서 다른 계정으로 로그인해 켜면 새 계정으로 옮긴다.
    insert into private.family_push_devices(endpoint,user_id,session_id,keys)
      values(device,me,sid,jsonb_build_object('p256dh',secret->>'p256dh','auth',secret->>'auth'))
      on conflict(endpoint) do update set user_id=excluded.user_id,session_id=excluded.session_id,
        keys=excluded.keys,updated_at=excluded.updated_at;
    -- 앱을 지웠다 다시 깐 흔적이 쌓이지 않게 계정당 최근 5대만 둔다.
    delete from private.family_push_devices d where d.endpoint in
      (select x.endpoint from private.family_push_devices x where x.user_id=me order by x.updated_at desc,x.endpoint offset 5);
    return 'true';
  end if;
  raise exception '지원하지 않는 요청이에요.';
end $$;
revoke all on function public.family_push(text,jsonb) from public,anon,authenticated;
grant execute on function public.family_push(text,jsonb) to authenticated;

-- 앱 서버 전용. 로그인 계정이 아니라 서버만 아는 값으로 확인한다.
-- take: 대기열을 비우고 보낼 기기와 알림 종류를 준다. 기기·종류마다 하나로 합치고, 1시간이 지난 것은 버린다.
-- drop: 푸시 회사가 없어졌다고 답한 구독을 지운다.
create function public.family_push_relay(token text,action text,endpoints text[] default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  work jsonb;
begin
  if not exists(select 1 from private.family_push_config c
      where c.token_sha256=encode(sha256(convert_to(token,'UTF8')),'hex')) then
    raise insufficient_privilege;
  end if;
  if action='drop' then
    delete from private.family_push_devices d where d.endpoint=any(endpoints);
    return 'true';
  elsif action='take' then
    with taken as (delete from private.family_push_events returning student_id,kind,created_at)
      select coalesce(jsonb_agg(distinct jsonb_build_object('endpoint',d.endpoint,'keys',d.keys,'kind',t.kind)),'[]'::jsonb) into work
      from taken t cross join lateral private.family_push_targets(t.student_id) d
      where t.created_at>clock_timestamp()-interval '1 hour';
    return work;
  end if;
  raise insufficient_privilege;
end $$;
revoke all on function public.family_push_relay(text,text,text[]) from public,anon,authenticated;
grant execute on function public.family_push_relay(text,text,text[]) to anon;
commit;
