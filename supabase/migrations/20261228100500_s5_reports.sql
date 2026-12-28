-- S5. 의견은 선택 항목이다. K8의 주간·월간 계산과 발행 시각을 수정하지 않는다.
begin;

-- F1 리포트는 학생 단위다. K8에서 stats.subject를 지정하지 않은 경우에는
-- 과거 수강까지 단일 과목인 경우에만 해당 과목으로 본다. 통합 리포트는 관리자 전용이다.
create function private.office_report_subject(r private.study_reports) returns text
language sql stable set search_path='' as $$
  select case when r.stats ? 'subject' then
    case when r.stats->>'subject' in ('english','math') then r.stats->>'subject' end
  else
    (select min(e.subject) from public.enrollments e where e.student_id=r.student_id
      having count(distinct e.subject)=1)
  end
$$;
create function private.office_report_allowed(r private.study_reports,a public.staff) returns boolean
language sql stable set search_path='' as $$
  select a.role in ('owner','ops') or exists(
    select 1 from public.enrollments e where e.student_id=r.student_id
      and e.status='active' and e.subject=private.office_report_subject(r) and private.office_can(e,a)
  )
$$;
revoke all on function private.office_report_subject(private.study_reports),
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
        'teacher_note',r.teacher_note,'published_at',r.published_at,'revision',r.revision
      ) order by r.period_end desc,r.id)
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
