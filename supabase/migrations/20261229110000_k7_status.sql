-- K7. 학부모의 자녀별 제출 현황. K5 뒤에 적용한다. 읽기 함수 하나만 더하고 표는 바꾸지 않는다.
-- 연결되고 동의한 자녀만 이름(실명)과 함께 돌려준다. 학생 번호를 받지 않으므로 범위를 바꿀 수 없다.
begin;
set local lock_timeout = '5s';
create function public.family_status() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if not exists(select 1 from auth.users u where u.id=me and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=now())) then
    raise exception '다시 로그인해 주세요.';
  end if;
  if private.family_student(me) is not null or not private.study_verified(me) then return '[]'; end if;

  return coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'homework',h.items) order by t.name,t.id)
    from private.guardian_links g
    join public.students t on t.id=g.student_id
    cross join lateral (
      -- 자녀마다 기한이 늦은 순으로 100개. 미제출을 먼저, 낸 숙제는 최근 제출부터 보여 준다.
      select coalesce(jsonb_agg(x.item order by x.submitted_at desc nulls first,x.due_at,x.id),'[]'::jsonb) as items from (
        select a.id,a.due_at,a.submitted_at,jsonb_build_object('id',a.id,'title',a.title,'subject',e.subject,
            'due_at',a.due_at,'submitted_at',a.submitted_at,'graded',a.graded_at is not null,
            'count',cardinality(a.problems),'correct',cardinality(a.problems)-cardinality(a.wrong),
            'earned',s.earned,'total',s.total,'commented',a.graded_at is not null and a.feedback ~ '[^[:space:]]') as item
        from private.study_assignments a
        join public.enrollments e on e.id=a.enrollment_id
        left join private.office_answer_keys k on k.assignment_id=a.id
        cross join lateral (
          -- family_results와 같은 계산
          select sum((q->>'points')::integer) as total,
            sum(case when (q->>'no')::integer=any(a.wrong) then 0 else (q->>'points')::integer end) as earned
          from jsonb_array_elements(k.answer_key->'items') q where a.graded_at is not null
        ) s
        -- 수강이 끝난 과목의 미제출은 더 낼 수 없으므로 뺀다.
        where e.student_id=t.id and (a.submitted_at is not null or e.status='active')
        order by a.due_at desc,a.id limit 100
      ) x
    ) h
    where g.user_id=me and t.status='active' and private.family_consented(t.id)),'[]'::jsonb);
end $$;
revoke all on function public.family_status() from public, anon, authenticated;
grant execute on function public.family_status() to authenticated;
commit;
