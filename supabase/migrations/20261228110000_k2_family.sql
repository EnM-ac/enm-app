-- K2. 학부모 가입과 학생 코드 로그인. F1과 S3(office_parent_invites) 뒤에 적용한다.
-- 새 표 2개와 함수만 더한다. 기존 표의 열·제약과 기존 함수는 바꾸지 않는다.
-- 학생은 익명 로그인 계정으로 들어온다. 기존 study_verified는 익명 계정을 거절하므로
-- 학생 기기가 쓸 수 있는 함수는 family와, 앞으로 private.family_student를 쓰는 함수뿐이다.
begin;
set local lock_timeout = '5s';

-- 학부모 화면에 다시 보여 주어야 해서 코드를 그대로 둔다. 직접 읽기는 모두 막는다.
create table private.student_codes (
  student_id uuid primary key references public.students(id) on delete cascade,
  code text not null unique check (code ~ '^[0-9A-HJKMNP-TV-Z]{10}$'),
  issued_at timestamptz not null default clock_timestamp()
);
-- 한 학생이 여러 기기에서 로그인할 수 있다. 기기마다 익명 계정이 하나다.
create table private.student_devices (
  user_id uuid primary key references auth.users(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  linked_at timestamptz not null default clock_timestamp()
);
create index student_devices_student on private.student_devices(student_id);

alter table private.student_codes enable row level security;
alter table private.student_devices enable row level security;
revoke all on private.student_codes, private.student_devices from public, anon, authenticated;
create policy deny_direct_access on private.student_codes
  for all to authenticated using (false) with check (false);
create policy deny_direct_access on private.student_devices
  for all to authenticated using (false) with check (false);

-- 학생당 학부모 2명. 예전 24시간 코드로 연결해도 같은 제한에 걸린다.
create function private.guard_guardian_count() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.user_id is null then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('guardian-count:'||new.student_id::text,0));
  if (select count(*) from private.guardian_links g
      where g.student_id=new.student_id and g.user_id is not null and g.id<>new.id)>=2 then
    raise exception '이 학생에게는 학부모가 이미 2명 연결돼 있어요. 선생님께 문의해 주세요.';
  end if;
  return new;
end $$;
revoke execute on function private.guard_guardian_count() from public, anon, authenticated;
create trigger guardian_links_count_guard before insert or update of user_id,student_id on private.guardian_links
  for each row execute function private.guard_guardian_count();

create function private.family_consented(p_student uuid) returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists(select 1 from private.guardian_consents c
    join private.guardian_links g on g.student_id=c.student_id and g.user_id=c.guardian_user_id
    where c.student_id=p_student and c.withdrawn_at is null)
$$;
-- 학생 기기의 학생. 재원이 끝나거나 동의가 철회되면 바로 null이 된다.
create function private.family_student(p_user uuid) returns uuid
language sql stable security invoker set search_path = '' as $$
  select d.student_id from private.student_devices d join public.students s on s.id=d.student_id
    where d.user_id=p_user and s.status='active' and private.family_consented(s.id)
$$;
revoke execute on function private.family_consented(uuid),private.family_student(uuid) from public, anon, authenticated;

-- 게시한 동의 문구의 버전과 필수 항목. 문구를 바꾸면 lib/consent.ts와 함께 새 마이그레이션으로 바꾼다.
create function private.consent_version() returns text
language sql immutable security invoker set search_path = '' as $$ select '2027-01-v1' $$;
create function private.consent_items() returns text[]
language sql immutable security invoker set search_path = '' as $$ select array['guardian','child_data'] $$;
revoke execute on function private.consent_version(),private.consent_items() from public, anon, authenticated;

create function public.family(action text, payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  is_guest boolean;
  is_admin boolean;
  sid uuid;
  invite private.office_parent_invites;
  profile private.student_profiles;
  entered text;
  fresh text;
  bytes bytea;
  consent jsonb := payload->'consent';
begin
  select coalesce(u.is_anonymous,false) into is_guest from auth.users u
    where u.id=me and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now());
  if not found then raise exception '다시 로그인해 주세요.'; end if;
  if action is null or jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>4096 then
    raise exception '요청 형식을 확인해 주세요.';
  end if;

  if action='role' then
    return jsonb_build_object('role',case
      when private.family_student(me) is not null then 'student'
      when not is_guest and private.study_verified(me)
        and exists(select 1 from private.guardian_links g where g.user_id=me) then 'parent'
      else 'unlinked' end);

  elsif action='login' then
    if not is_guest then raise exception '로그아웃한 뒤 학생 코드로 다시 들어와 주세요.'; end if;
    entered := translate(upper(regexp_replace(coalesce(payload->>'code',''),'[[:space:]-]','','g')),'OIL','011');
    -- 재발급과 같은 순서로 학생 행을 먼저 잠그고, 잠근 뒤 코드를 다시 확인한다.
    select c.student_id into sid from private.student_codes c where c.code=entered;
    perform 1 from public.students s where s.id=sid and s.status='active' for share;
    if not found or not exists(select 1 from private.student_codes c where c.student_id=sid and c.code=entered)
        or not private.family_consented(sid) then
      raise exception '학생 코드를 확인해 주세요. 새 코드가 발급됐다면 이전 코드는 쓸 수 없어요.';
    end if;
    insert into private.student_devices(user_id,student_id) values(me,sid)
      on conflict(user_id) do update set student_id=excluded.student_id,linked_at=excluded.linked_at;
    return '{"ok":true}';
  end if;

  -- 여기부터는 이메일 인증을 마친 계정만 쓴다.
  if is_guest or not private.study_verified(me) then
    raise exception '이메일 인증을 마친 계정으로 로그인해 주세요.';
  end if;
  is_admin := exists(select 1 from public.staff t
    where t.id=private.current_staff_id() and t.active and t.role in ('owner','ops'));

  if action='join' then
    if private.current_staff_id() is not null then raise exception '학부모 전용 계정으로 로그인해 주세요.'; end if;
    entered := payload->>'invite';
    if entered is null or entered !~ '^[0-9a-f]{64}$' then raise exception '초대 링크를 다시 확인해 주세요.'; end if;
    -- 지금 게시한 버전에 필수 항목을 모두 동의해야 연결한다. 화면의 lib/consent.ts와 같아야 한다.
    if consent->>'version' is distinct from private.consent_version()
        or jsonb_typeof(consent->'items') is distinct from 'array'
        or not (consent->'items' @> to_jsonb(private.consent_items())
          and consent->'items' <@ to_jsonb(private.consent_items())) then
      raise exception '보호자 동의가 필요해요. 화면을 새로 고친 뒤 동의 내용을 확인해 주세요.';
    end if;
    select i.student_id into sid from private.office_parent_invites i
      where i.token_hash=sha256(convert_to(entered,'UTF8'));
    perform 1 from public.students s where s.id=sid and s.status='active' for update;
    if not found then raise exception '사용할 수 없는 초대 링크예요. 선생님께 새 링크를 요청해 주세요.'; end if;
    -- 잠그는 동안 재발급됐을 수 있어 다시 확인한다.
    select * into invite from private.office_parent_invites i
      where i.student_id=sid and i.token_hash=sha256(convert_to(entered,'UTF8'));
    select * into profile from private.student_profiles p where p.student_id=sid;
    if invite.student_id is null or profile.code is distinct from payload->>'student'
        or profile.class_name is distinct from payload->>'class'
        or not exists(select 1 from public.enrollments e where e.student_id=sid and e.status='active') then
      raise exception '사용할 수 없는 초대 링크예요. 선생님께 새 링크를 요청해 주세요.';
    end if;
    -- 자녀 확인. 등록된 이름을 화면에 보여 주지 않고, 입력한 이름은 저장하지 않는다.
    if not exists(select 1 from public.students s where s.id=sid
        and regexp_replace(normalize(s.name,NFC),'[[:space:]]','','g')
          =regexp_replace(normalize(coalesce(payload->>'child_name',''),NFC),'[[:space:]]','','g')) then
      raise exception '자녀 이름이 등록된 정보와 달라요. 이름을 확인하거나 선생님께 문의해 주세요.';
    end if;
    if not exists(select 1 from private.guardian_links g where g.student_id=sid and g.user_id=me) then
      insert into private.guardian_links(student_id,user_id,created_by,label)
        select sid,me,invite.issued_by,x.label
          from unnest(array['학부모 1','학부모 2','학부모 3']) with ordinality x(label,n)
          where not exists(select 1 from private.guardian_links g where g.student_id=sid and g.label=x.label)
          order by x.n limit 1;
      if not found then raise exception '연결하지 못했어요. 선생님께 문의해 주세요.'; end if;
    end if;
    insert into private.guardian_consents(student_id,guardian_user_id,policy_version,items)
      values(sid,me,private.consent_version(),private.consent_items())
      on conflict(student_id,guardian_user_id) where withdrawn_at is null do nothing;
    return jsonb_build_object('student_id',sid);

  elsif action='children' then
    return coalesce((select jsonb_agg(jsonb_build_object(
        'id',s.id,'code',p.code,'class_name',p.class_name,'nickname',p.nickname,
        'consented',private.family_consented(s.id),
        'login_code',case when private.family_consented(s.id) then c.code end) order by p.code)
      from private.guardian_links g join public.students s on s.id=g.student_id and s.status='active'
      join private.student_profiles p on p.student_id=s.id
      left join private.student_codes c on c.student_id=s.id
      where g.user_id=me),'[]'::jsonb);

  elsif action in ('nickname','issue') then
    sid := (payload->>'student_id')::uuid;
    perform 1 from public.students s where s.id=sid and s.status='active' for update;
    if not found or not (exists(select 1 from private.guardian_links g where g.student_id=sid and g.user_id=me)
        or (action='issue' and is_admin)) then
      raise exception '연결된 자녀만 관리할 수 있어요.';
    end if;

    if action='nickname' then
      entered := btrim(payload->>'nickname');
      if entered is null or length(entered) not between 1 and 20 or entered ~ '[[:cntrl:]]' then
        raise exception '닉네임을 1~20자로 입력해 주세요.';
      end if;
      update private.student_profiles set nickname=entered where student_id=sid;
      if not found then raise exception '학생 정보가 아직 등록되지 않았어요.'; end if;
      return '{"ok":true}';
    end if;

    -- 보호자 동의(K3) 전에는 학생 코드를 만들지 않는다.
    if not private.family_consented(sid) then raise exception '보호자 동의를 마친 뒤 학생 코드를 만들 수 있어요.'; end if;
    select c.code into fresh from private.student_codes c where c.student_id=sid;
    if fresh is not null and payload->'reissue' is distinct from 'true'::jsonb then
      return jsonb_build_object('login_code',fresh);
    end if;
    -- UUID v4에서 버전·변형 비트가 든 6·8번 바이트를 뺀 무작위 바이트 10개를 쓴다(50비트).
    bytes := decode(replace(gen_random_uuid()::text,'-',''),'hex');
    select string_agg(substr('0123456789ABCDEFGHJKMNPQRSTVWXYZ',(get_byte(bytes,n)&31)+1,1),'' order by n)
      into fresh from unnest(array[0,1,2,3,4,5,9,10,11,12]) n;
    insert into private.student_codes(student_id,code) values(sid,fresh)
      on conflict(student_id) do update set code=excluded.code,issued_at=excluded.issued_at;
    -- 익명 계정을 지우면 기기 연결과 로그인 세션도 함께 지워진다. 일반 계정은 지우지 않는다.
    delete from auth.users u using private.student_devices d
      where d.student_id=sid and u.id=d.user_id and u.is_anonymous;
    delete from private.student_devices where student_id=sid;
    if is_admin then
      insert into public.audit_log(action,entity_id,created_by)
        values('family.student_code',sid,private.current_staff_id());
    end if;
    return jsonb_build_object('login_code',fresh);
  end if;
  raise exception '지원하지 않는 요청이에요.';
exception
  when invalid_text_representation then raise exception '요청 형식을 확인해 주세요.';
end $$;
revoke all on function public.family(text,jsonb) from public, anon, authenticated;
grant execute on function public.family(text,jsonb) to authenticated;
commit;
