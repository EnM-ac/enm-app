'use client';

import {useState, type FormEvent} from 'react';
import type {OfficeProps} from '@/lib/office/model';
import {hasFeedback, kinds, problemRanges, scoreText, submissionText, type Assignment} from '@/lib/office/homework';

function Photo({src, number}: {src: string; number: number}) {
  const [failed, setFailed] = useState(false);
  const label = '풀이 사진 '+number;
  return failed ? <p className="error">{label}을 열지 못했어요. 제출 상태를 새로고침해 주세요.</p> :
    <a href={src} target="_blank" rel="noopener noreferrer" aria-label={label+' 새 창에서 확대'}>
      <img src={src} loading="lazy" alt={label} style={{display:'block',width:'100%',maxHeight:420,objectFit:'contain'}}
        onError={() => setFailed(true)}/>
    </a>;
}

function Review({task, busy, run, preview, close, active, subject}: OfficeProps & {
  task: Assignment; close: () => void; active: boolean;
}) {
  const [wrong, setWrong] = useState(task.wrong);
  const [confirmed, setConfirmed] = useState(!!task.graded_at);
  const [suggested, setSuggested] = useState(false);
  const [feedback, setFeedback] = useState(task.feedback);
  const ref = {id: task.id, revision: task.revision};
  const blocked = busy || !active;
  const items = task.items ?? [];
  const labels = new Map(items.map(item => [item.no, kinds[item.type]+' '+item.points+'점 · ']));

  async function compare() {
    try {
      const result = await run('compare', ref);
      setWrong(result.wrong);
      setSuggested(true);
      setConfirmed(true);
    } catch { /* 저장하지 않고 공통 메시지를 표시한다. */ }
  }
  async function grade(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked || !confirmed) return;
    try {
      await run('grade', {...ref, wrong, feedback: feedback.trim()});
      close();
    } catch { /* 실패 시 입력한 내용은 유지한다. */ }
  }

  return <form className="stack" onSubmit={grade}>
    {task.instructions && <p style={{whiteSpace: 'pre-wrap'}}>{task.instructions}</p>}
    {task.solution && <div><strong>학생 풀이</strong><p style={{whiteSpace:'pre-wrap'}}>{task.solution}</p></div>}
    {task.photo_count > 0 && <>
      <p className="help">사진을 누르면 새 창에서 확대할 수 있어요.</p>
      <div className="grid2">
        {Array.from({length: task.photo_count}, (_, i) => <Photo key={i} number={i+1} src={preview
          ? (subject==='english'?'/office-english.svg':'/office-sample.svg')
          : '/api/office/photo/'+task.id+'/'+i+'?revision='+task.revision}/>)}
      </div>
    </>}
    <div className="row">
      <strong>오답 표시</strong>
      {(task.kind === 'choice' || task.kind === 'short' || task.kind === 'mixed') &&
        <button className="secondary" type="button" disabled={blocked} onClick={compare}>정답지와 대조</button>}
      <button type="button" className="secondary" disabled={blocked}
        onClick={() => {setWrong([]); setConfirmed(true); setSuggested(false);}}>모두 정답</button>
    </div>
    <p className="help">{suggested
      ? '앞뒤 공백과 대소문자를 무시하고 대조했어요. 오답 표시를 확인해 주세요.'
      : '틀린 번호만 체크해 주세요. 틀린 문제가 없으면 모두 정답을 눌러 주세요.'}</p>
    <div className="fields" role="group" aria-label="문항별 제출 답과 오답 선택">
      {task.problems.map(no => <label className="check" key={no}>
        <input type="checkbox" disabled={blocked} aria-label={no+'번 오답'} checked={wrong.includes(no)}
          onChange={e => {
            setConfirmed(true);
            setWrong(e.target.checked ? [...wrong, no].sort((a,b) => a-b) : wrong.filter(n => n !== no));
          }}/>
        <span style={{overflowWrap:'anywhere'}}>{no}번 · {labels.get(no)}{task.answers[no] || (task.photo_count || task.solution ? '풀이 참조' : '미입력')}</span>
      </label>)}
    </div>
    <p aria-live="polite">{confirmed
      ? scoreText(task, wrong) + ' · ' +
        (wrong.length ? '오답 '+problemRanges(wrong)+'번' : '모두 정답')
      : '아직 채점하지 않았어요.'}</p>
    <label>학생·학부모에게 전달할 코멘트
      <textarea value={feedback} disabled={blocked} maxLength={3000} rows={3} placeholder="다시 확인할 풀이와 잘한 점"
        onChange={event => setFeedback(event.target.value)}/>
    </label>
    {!active && <p className="help">현재 수강 중인 학생의 채점만 저장할 수 있어요.</p>}
    <div className="row">
      <button className="primary" disabled={blocked || !confirmed}>{task.graded_at ? '채점 수정 저장' : '채점 저장'}</button>
      <button type="button" className="secondary" disabled={busy} onClick={close}>닫기</button>
    </div>
  </form>;
}

function Queue(props: OfficeProps) {
  const {data, subject, busy} = props;
  const roster = new Map(data.enrollments.filter(e => e.subject === subject).map(e => [e.id,e]));
  const submitted = data.assignments.filter(a => a.submitted_at && roster.has(a.enrollment_id));
  const [completed, setCompleted] = useState(false);
  const [open, setOpen] = useState('');
  const [withoutFeedback, setWithoutFeedback] = useState(false);
  const uncommented = submitted.filter(a => a.graded_at && !hasFeedback(a));
  const rows = (completed && withoutFeedback ? uncommented : submitted.filter(a => !!a.graded_at === completed))
    .sort((a,b) => completed ? Date.parse(b.graded_at!) - Date.parse(a.graded_at!)
      : Date.parse(a.submitted_at!) - Date.parse(b.submitted_at!));
  return <div className="stack">
    <div className="segmented" role="group" aria-label="채점 상태">
      {[false, true].map(done => <button key={String(done)} disabled={busy} aria-pressed={completed === done}
        onClick={() => {setCompleted(done); setWithoutFeedback(false); setOpen('');}}>
        {done ? '채점 완료' : '채점 대기'} {submitted.filter(a => !!a.graded_at === done).length}
      </button>)}
    </div>
    {completed && <label className="check">
      <input type="checkbox" checked={withoutFeedback} disabled={busy}
        onChange={e => {setWithoutFeedback(e.target.checked); setOpen('');}}/>
      코멘트 미작성만 보기 ({uncommented.length}건)
    </label>}
    {!rows.length && <p className="empty-state">{withoutFeedback ? '미작성 코멘트가 없어요.'
      : completed ? '채점을 마친 숙제가 없어요.' : '채점할 숙제가 없어요.'}</p>}
    {rows.map(task => {
      const course = roster.get(task.enrollment_id)!;
      const active = course.status === 'active' && data.students.some(s => s.id === course.student_id && s.status === 'active');
      return <article className="panel stack" key={task.id}>
        <div className="row"><strong>{task.title}</strong><span className="pill">{kinds[task.kind]}</span></div>
        <p>{[course.code, course.name, course.class_name].filter(Boolean).join(' · ')}</p>
        <p className="help">{submissionText(task)} · {task.problems.length}문제
          {task.photo_count > 0 && ' · 사진 '+task.photo_count+'장'}</p>
        {open === task.id ? <Review key={task.revision} {...props} task={task} active={active} close={() => setOpen('')}/> : <>
          {task.graded_at && <>
            <div className="row">
              <strong>{scoreText(task)}</strong>
              <span className="pill">{hasFeedback(task) ? '코멘트 작성' : '코멘트 미작성'}</span>
            </div>
            <p>{task.wrong.length ? '오답 '+problemRanges(task.wrong)+'번' : '모두 정답'}</p>
            {hasFeedback(task) && <p style={{whiteSpace:'pre-wrap'}}>{task.feedback}</p>}
          </>}
          <div className="row"><button className="secondary" disabled={busy} onClick={() => setOpen(task.id)}>
            {!active ? '풀이 확인' : task.graded_at ? '채점 검토' : '채점하기'}
          </button></div>
        </>}
      </article>;
    })}
  </div>;
}

export default function Grading(props: OfficeProps) {
  return <Queue key={props.subject} {...props}/>;
}
