-- K12 수강 과목. 과목별 로고를 고르려고 앱이 과목 이름만 읽는다. K11 뒤에 적용한다. 기존 표와 함수는 바꾸지 않는다.
-- 이 함수가 없는 DB에서도 앱은 멈추지 않고 두 과목 로고(11-3)를 보여 준다.
begin;
set local lock_timeout = '5s';

-- 학생 기기에는 본인, 학부모에게는 연결되고 동의한 재원생 자녀가 듣는 과목을 겹치지 않게 모아 준다.
-- 자녀 조건은 family_grades와 같다. 끝난 수강은 빼고 쉬는 수강은 넣는다. 누가 듣는지는 싣지 않는다.
create function public.family_subjects() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  own uuid;
begin
  if not exists(select 1 from auth.users u where u.id=me and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=now())) then
    raise exception '다시 로그인해 주세요.';
  end if;
  own := private.family_student(me);
  if own is null and not private.study_verified(me) then return '[]'; end if;

  return coalesce((select jsonb_agg(distinct e.subject order by e.subject)
    from public.enrollments e join public.students t on t.id=e.student_id
    where e.status<>'ended' and case when own is not null then t.id=own
      else t.status='active' and private.family_consented(t.id)
        and exists(select 1 from private.guardian_links g where g.student_id=t.id and g.user_id=me) end),'[]'::jsonb);
end $$;
revoke all on function public.family_subjects() from public, anon, authenticated;
grant execute on function public.family_subjects() to authenticated;
commit;
