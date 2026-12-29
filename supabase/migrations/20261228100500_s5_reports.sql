-- S5. 의견은 선택 항목이다. K8의 주간·월간 계산과 발행 시각을 수정하지 않는다.
begin;

-- K8 리포트는 학생·기간별 한 건이다. 숙제가 없는 과목은 subjects에 없으므로
-- 집계 키 하나만으로 단일 과목이라고 판단하면 안 된다. 과거 수강까지 확인한다.
create function private.office_report_subject(r private.study_reports) returns text
language sql stable set search_path='' as $$
  select case
    when r.stats ? 'subjects' then
      case when jsonb_typeof(r.stats->'subjects') = 'object' then
        -- 수강 과목이 나중에 바뀌어도 이전 과목의 집계와 의견은 넘기지 않는다.
        case when (r.stats->'subjects') - only_subject = '{}'::jsonb
          and (not (r.stats ? 'subject') or r.stats->>'subject'=only_subject)
          then only_subject end
      end
    -- 초기 과목별 리포트는 명시된 과목을 유지한다.
    when r.stats ? 'subject' then
      case when r.stats->>'subject' in ('english','math') then r.stats->>'subject' end
    else only_subject
  end
  from (select case when count(distinct e.subject)=1 then min(e.subject) end as only_subject
        from public.enrollments e where e.student_id=r.student_id) scope
$$;

-- 과목별로 허용한 정수만 추린다. 원본 객체, 코멘트, 답안은 반환하지 않는다.
-- 집계가 없는 구버전(null)과 해당 기간 출제 없음({})은 화면에서 구분한다.
create function private.office_report_summary(subjects jsonb) returns jsonb
language sql immutable strict set search_path='' as $$
  select case when jsonb_typeof(subjects)='object' then
    coalesce(jsonb_object_agg(subject, numbers), '{}'::jsonb) end
  from (
    select subject, jsonb_object_agg(metric.key, metric.value) as numbers
    from (values ('english'), ('math')) as s(subject)
    cross join lateral jsonb_each(case when jsonb_typeof(subjects->subject)='object'
      then subjects->subject else '{}'::jsonb end) metric
    where metric.key in ('assigned','submitted','late','graded','questions','correct','earned','total')
      and jsonb_typeof(metric.value)='number' and metric.value::text ~ '^[0-9]{1,15}$'
    group by subject
  ) sanitized
$$;
create function private.office_report_allowed(r private.study_reports,a public.staff) returns boolean
language sql stable set search_path='' as $$
  select a.role in ('owner','ops') or exists(
    select 1 from public.enrollments e where e.student_id=r.student_id
      and e.status='active' and e.subject=private.office_report_subject(r) and private.office_can(e,a)
  )
$$;
revoke all on function private.office_report_subject(private.study_reports),
  private.office_report_summary(jsonb),
  private.office_report_allowed(private.study_reports,public.staff) from public,anon,authenticated;

create function public.office_reports(action text,payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor public.staff := private.office_actor();
  report private.study_reports;
  note_text text := btrim(payload->>'teacher_note');
begin
  if action='list' then
    -- stats에는 다른 과목 정보가 섞일 수 있으므로 서버에서 필요한 필드만 추린다.
    return coalesce((select jsonb_agg(jsonb_build_object(
        'id',r.id,'student_id',r.student_id,'subject',private.office_report_subject(r),
        'period',r.period,'period_start',r.period_start,'period_end',r.period_end,
        'subjects',private.office_report_summary(r.stats->'subjects'),
        'teacher_note',r.teacher_note,'published_at',r.published_at,'revision',r.revision
      ) order by r.period_end desc,r.period,r.id)
      from private.study_reports r where private.office_report_allowed(r,actor)), '[]'::jsonb);
  end if;
  if action is distinct from 'note' or jsonb_typeof(payload->'teacher_note') is distinct from 'string'
    or length(note_text)>500 or note_text ~ '[[:cntrl:]]'
    or position(chr(8232) in note_text)>0 or position(chr(8233) in note_text)>0 then
    raise exception '의견을 한 줄로 500자 이내에 입력해 주세요.';
  end if;
  select * into report from private.study_reports r where r.id=(payload->>'id')::uuid
    and private.office_report_allowed(r,actor) for update;
  if not found then
    raise exception using errcode='42501',message='담당 과목의 리포트만 수정할 수 있어요.';
  end if;
  if report.revision is distinct from (payload->>'revision')::int then
    raise exception '리포트가 변경됐어요. 새로고침한 뒤 다시 입력해 주세요.';
  end if;
  update private.study_reports set teacher_note=note_text,
    note_by=case when note_text<>'' then actor.id end,revision=revision+1 where id=report.id;
  insert into public.audit_log(action,entity_id,created_by) values('office.report_note',report.id,actor.id);
  return jsonb_build_object('ok',true);
exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception '리포트 정보를 확인해 주세요.';
end $$;
revoke all on function public.office_reports(text,jsonb) from public,anon,authenticated;
grant execute on function public.office_reports(text,jsonb) to authenticated;
commit;
