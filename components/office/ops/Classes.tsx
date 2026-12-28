import {useState} from 'react';
import type {OfficeProps} from '@/lib/office/model';
import type {Session} from '@/lib/office/ops/types';
import {kstDateTimeToUtc, utcToKstDateTime, utcToKstDate} from '@/lib/office/ops/domain';
import {makeupActual} from '@/lib/office/ops/learning';
import {time, today, studentLabel, scheduleTimes, needsMakeup} from '@/lib/office/ops/actions';
import {Editor, Options, Segments} from './Forms';

const attendance = {scheduled:'예정', completed:'출석', absent:'결석', cancelled:'취소'};
const makeup = {required:'보강 필요', discussing:'일정 협의 중', not_required:'보강 없음', resolved:'처리 완료'};
const journal = {progress:'진도',homework:'숙제',assessment:'학습 평가',next_plan:'다음 수업 계획'};
type EditProps = OfficeProps & {close:()=>void};

function Schedule(props: EditProps & {session?:Session; replacement?:boolean; date:string}) {
  const {data,subject,admin,session:s,replacement,date} = props;
  const enrollments = data.enrollments.filter(e => e.subject===subject && e.status==='active'
    && (admin || e.teacher_id===data.currentStaff.id));
  const minutes = data.settings_versions.slice().sort((a,b)=>b.revision-a.revision)[0]?.values.default_session_minutes || 90;
  const start = s && !replacement ? utcToKstDateTime(s.starts_at) : (date || today())+'T17:00';
  const endFor = (value:string) => utcToKstDateTime(new Date(Date.parse(kstDateTimeToUtc(value))+minutes*60000).toISOString());
  const [end, setEnd] = useState(s && !replacement ? utcToKstDateTime(s.ends_at) : endFor(start));
  const title = replacement ? '보강 등록' : s ? '일정 수정' : '수업 등록';
  return <Editor {...props} action={replacement ? 'session.makeup' : s ? 'session.save' : 'session.bulk'}
    submit={title} payload={v=>{
      const enrollment = s || enrollments.find(e=>e.id===v.enrollment_id);
      if (!enrollment) throw new Error('진행 중인 수강을 선택해 주세요.');
      const repeat = s ? 1 : Number(v.repeat_count);
      const times = scheduleTimes(v.starts_at, v.ends_at, repeat, enrollment.teacher_id, enrollment.student_id,
        data.sessions, replacement ? undefined : s?.id);
      return {...times, mode:v.mode, location:v.location,
        ...(s ? {id:s.id,revision:s.revision} : {enrollment_id:v.enrollment_id,repeat_count:repeat}),
        ...(!replacement && {attendance_note:v.attendance_note})};
    }}>
    <strong>{title}</strong>
    {!s && <div className="fields">
      <label>수강 선택<select required name="enrollment_id" defaultValue="">
        <option value="">학생 선택</option>
        {enrollments.map(e=><option key={e.id} value={e.id}>{studentLabel(data.students.find(t=>t.id===e.student_id))} · {data.staff.find(t=>t.id===e.teacher_id)?.name} · {e.started_on}</option>)}
      </select></label>
      <label>주간 반복 횟수<input type="number" required min="1" max="32" name="repeat_count" defaultValue={1}/></label>
    </div>}
    <div className="fields">
      <label>시작<input type="datetime-local" name="starts_at" defaultValue={start} required onChange={event=>{
        const input = event.currentTarget;
        if (input.value && input.validity.valid) setEnd(endFor(input.value));
      }}/></label>
      <label>종료<input type="datetime-local" name="ends_at" required value={end} onChange={e=>setEnd(e.target.value)}/></label>
      <label>수업 방식<select name="mode" defaultValue={s?.mode || 'offline'}><option value="offline">대면</option><option value="online">온라인</option></select></label>
      <label>장소<input name="location" maxLength={1000} defaultValue={s?.location}/></label>
    </div>
    {!replacement && <label>수업 메모<textarea name="attendance_note" maxLength={10000} defaultValue={s?.attendance_note}/></label>}
    <p className="help">{replacement ? '원수업과 같은 회차로 처리해요.' : '한국 시간 기준이에요. 시작을 바꾸면 종료 시각을 기본 수업 시간에 맞춰요.'}</p>
  </Editor>;
}

function LessonActions(props: OfficeProps & {session:Session}) {
  const {data,session:s} = props;
  const [mode,setMode] = useState('');
  const [status,setStatus] = useState<string>(s.status);
  const record = data.lesson_journals.find(j=>j.session_id===s.id);
  const follow = data.makeup_followups.find(j=>j.session_id===s.id);
  const actual = makeupActual(s, data.sessions);
  const missed = !s.makeup_of_id && (s.status==='absent' || s.status==='cancelled');
  const close = () => {setMode(''); setStatus(s.status);};
  const options = {attendance:'출결', ...(s.status==='scheduled' ? {schedule:'일정 수정'} : {}),
    ...(s.status==='completed' ? {journal:record?'일지 수정':'일지 작성'} : {}),
    ...(missed && !actual ? {follow:'보강 관리', replacement:'보강 등록'} : {})};
  return <div className="stack">
    {s.attendance_note && <p>{s.attendance_note}</p>}
    {record && <details><summary>수업일지 보기</summary>
      {(Object.keys(journal) as (keyof typeof journal)[]).map(key=><p key={key}>{journal[key]} · {record[key] || '미기록'}</p>)}
    </details>}
    {missed && <p className="help">{actual ? '보강 '+attendance[actual] : makeup[follow?.status || 'required']}
      {!actual && follow?.due_on && ' · '+follow.due_on}{follow?.note && ' · '+follow.note}</p>}
    {!mode && <div className="row">{Object.entries(options).map(([key,label])=>
      <button key={key} type="button" className="secondary" onClick={()=>setMode(key)}>{label}</button>)}</div>}
    {mode==='attendance' && <Editor {...props} action="session.attendance" close={close} submit="출결 저장"
      payload={v=>({id:s.id,revision:s.revision,status,attendance_note:v.attendance_note,
        consume_credit:status==='completed' || (status==='absent' && !!v.consume)})}>
      <label>출결 상태<select value={status} onChange={e=>setStatus(e.target.value)}><Options labels={attendance}/></select></label>
      {status==='absent' && <label className="check"><input name="consume" type="checkbox" defaultChecked={s.status==='absent' && s.consumes_credit}/>결석 회차 차감</label>}
      <label>출결 메모<textarea name="attendance_note" defaultValue={s.attendance_note} maxLength={10000}/></label>
    </Editor>}
    {(mode==='schedule'||mode==='replacement') && <Schedule {...props} close={close} date="" replacement={mode==='replacement'}/>}
    {mode==='journal' && <Editor {...props} action="learning.journal.save" close={close} submit="일지 저장"
      payload={v=>({...v,session_id:s.id,revision:record?.revision||0})}>
      <div className="fields">{(Object.keys(journal) as (keyof typeof journal)[]).map(key=>
        <label key={key}>{journal[key]}<textarea name={key} maxLength={5000} required={key==='progress'} defaultValue={record?.[key]}/></label>)}</div>
    </Editor>}
    {mode==='follow' && <Editor {...props} action="learning.makeup.save" close={close} submit="보강 상태 저장"
      payload={v=>({...v,session_id:s.id,revision:follow?.revision||0})}>
      <div className="fields">
        <label>보강 상태<select name="status" defaultValue={follow?.status || 'required'}><Options labels={makeup}/></select></label>
        <label>협의 기한<input name="due_on" type="date" defaultValue={follow?.due_on || ''}/></label>
      </div>
      <label>메모<textarea name="note" maxLength={3000} defaultValue={follow?.note}/></label>
    </Editor>}
  </div>;
}

export default function Classes(props: OfficeProps) {
  const {data,subject,admin} = props;
  const [adding,setAdding] = useState(false);
  const [view,setView] = useState('schedule');
  const [date,setDate] = useState('');
  const ours = (r:{subject:string;teacher_id:string}) => r.subject===subject && (admin || r.teacher_id===data.currentStaff.id);
  const available = data.enrollments.some(e=>ours(e) && e.status==='active');
  const sessions = data.sessions.filter(ours);
  const pending = sessions.filter(s=>needsMakeup(s,data));
  const rows = (view==='makeup' ? pending : sessions)
    .filter(s=>!date || utcToKstDate(s.starts_at)===date)
    .filter(s=>view!=='journal' || s.status==='completed')
    .sort((a,b)=>{
      if (view==='schedule' && a.status!==b.status) {
        if (a.status==='scheduled') return -1;
        if (b.status==='scheduled') return 1;
      }
      return a.status==='scheduled' ? Date.parse(a.starts_at)-Date.parse(b.starts_at) : Date.parse(b.starts_at)-Date.parse(a.starts_at);
    });
  return <div className="stack">
    <section className="panel stack">
      <div className="row"><h2>수업 일정</h2>
        {!adding && available && <button className="primary" onClick={()=>setAdding(true)}>수업 등록</button>}
      </div>
      {!available && <p className="help">수업을 등록하려면 학생 메뉴에서 진행 중인 수강을 먼저 추가해 주세요.</p>}
      {adding ? <Schedule {...props} date={date} close={()=>setAdding(false)}/> : <>
        <Segments labels={{schedule:'시간표',journal:'수업일지',makeup:'보강 대기 '+pending.length}} value={view} onChange={v=>{setDate('');setView(v);}}/>
        <div className="row"><input aria-label="수업일" type="date" value={date} onChange={e=>setDate(e.target.value)}/>
          <button className="secondary" onClick={()=>setDate(today())}>오늘</button>
          <button className="secondary" onClick={()=>setDate('')}>전체</button>
        </div></>}
    </section>
    {!rows.length && <p className="empty-state">{view==='makeup' ? '보강을 기다리는 수업이 없어요.' : view==='journal' ? '일지를 작성할 출석 수업이 없어요.' : '표시할 수업이 없어요.'}</p>}
    {rows.map(s=><article className="panel stack" key={s.id+'-'+s.revision}>
      <div className="row"><strong>{studentLabel(data.students.find(t=>t.id===s.student_id))} · {time(s.starts_at)} – {utcToKstDateTime(s.ends_at).slice(11)}</strong>
        <span className="pill">{s.makeup_of_id && '보강 · '}{attendance[s.status]}</span></div>
      <p>{data.staff.find(t=>t.id===s.teacher_id)?.name} · {s.mode==='online'?'온라인':'대면'} {s.location}</p>
      <LessonActions {...props} session={s}/>
    </article>)}
  </div>;
}
