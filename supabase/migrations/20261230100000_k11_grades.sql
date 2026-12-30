-- K11 학년. 학년별 화면을 고르려고 앱이 학년 글자만 읽는다. K8 뒤에 적용한다. 기존 표와 함수는 바꾸지 않는다.
-- 이 함수가 없는 DB에서도 앱은 멈추지 않고 중학생 화면과 중·고등 리포트를 보여 준다.
begin;
set local lock_timeout = '5s';

-- 학생 기기에는 본인, 학부모에게는 연결되고 동의한 재원생 자녀의 id와 학년만 준다. 이름은 싣지 않는다.
-- 자녀 조건은 family_reports와 같다. 학년은 자유 글자이고 비어 있으면 null이다.
create function public.family_grades() returns jsonb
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

  return coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'grade',nullif(btrim(t.grade),'')) order by t.id)
    from public.students t
    where case when own is not null then t.id=own
      else t.status='active' and private.family_consented(t.id)
        and exists(select 1 from private.guardian_links g where g.student_id=t.id and g.user_id=me) end),'[]'::jsonb);
end $$;
revoke all on function public.family_grades() from public, anon, authenticated;
grant execute on function public.family_grades() to authenticated;
commit;
