-- K9. 학생·학부모 공지 읽기. F1과 K2 뒤에 적용한다. 함수 하나만 더하고 표는 바꾸지 않는다.
-- S6이 게시할 때 고정한 받는 수강(notice_recipients)이 있는 공지만 보여 준다.
-- 받는 수강이 없는 공지를 전체 공지로 넓혀 해석하지 않는다.
begin;
create function public.family_notices(notice uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  is_admin boolean;
  is_parent boolean;
  own uuid;
begin
  if not exists(select 1 from auth.users u where u.id=me and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=now())) then
    raise exception '다시 로그인해 주세요.';
  end if;
  own := private.family_student(me);
  is_parent := own is null and private.study_verified(me);
  -- 두 화면을 모두 여는 관리자는 게시된 공지를 전부 본다.
  is_admin := is_parent and exists(select 1 from public.staff t
    where t.id=private.current_staff_id() and t.active and t.role in ('owner','ops'));

  return coalesce((select jsonb_agg(x.item order by x.published_at desc,x.id) from (
    select n.id,n.published_at,jsonb_build_object('id',n.id,'title',n.title,'subject',n.subject,'published_at',n.published_at,
        'children',case when is_parent and not is_admin then to_jsonb(r.children) else '[]' end)
      || case when notice is null then '{}' else jsonb_build_object('body',n.body) end as item
    from private.notices n
    cross join lateral (
      select array_agg(distinct coalesce(nullif(p.nickname,''),p.code)) filter (where p.code is not null) as children,
        count(*) as total
      from private.notice_recipients t join public.enrollments e on e.id=t.enrollment_id
      join public.students s on s.id=e.student_id
      left join private.student_profiles p on p.student_id=s.id
      where t.notice_id=n.id and (is_admin or s.id=own
        or (is_parent and s.status='active' and private.family_consented(s.id)
          and exists(select 1 from private.guardian_links g where g.student_id=s.id and g.user_id=me)))
    ) r
    where n.published_at<=clock_timestamp() and r.total>0 and (notice is null or n.id=notice)
    order by n.published_at desc,n.id limit 100
  ) x),'[]'::jsonb);
end $$;
revoke all on function public.family_notices(uuid) from public, anon, authenticated;
grant execute on function public.family_notices(uuid) to authenticated;
commit;
