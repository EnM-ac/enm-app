'use client';

import {useState, type FormEvent} from 'react';
import {Plus} from 'lucide-react';
import type {OfficeProps} from '@/lib/office/model';
import {answerKey, assignmentStatus, homeworkStats, kinds, kst, parseDue, parseProblems,
  hasFeedback, problemRanges, scoreText, submissionText, visibleHomework, type ItemSettings, type ItemType, type Kind} from '@/lib/office/homework';

function Composer({data, subject, run, busy, close}: OfficeProps & {close: () => void}) {
  const active = new Set(data.students.filter(s => s.status === 'active').map(s => s.id));
  const courses = data.enrollments.filter(e =>
    e.subject === subject && e.status === 'active' && active.has(e.student_id));
  const groups = [...new Set(courses.map(e => e.class_name).filter(Boolean))].sort();
  const [group, setGroup] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [kind, setKind] = useState<Kind>('photo');
  const [raw, setRaw] = useState('');
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [settings, setSettings] = useState<ItemSettings>({});
  const [error, setError] = useState('');
  const [due] = useState(() => kst(new Date(Date.now() + 3 * 86400000).toISOString()).slice(0,10) + 'T21:00');
  const options = courses.filter(e => !group || e.class_name === group);
  const recipients = options.filter(e => chosen.includes(e.id)).map(e => e.id);
  let problems: number[] = [];
  let rangeError = '';
  if (raw) {
    try { problems = parseProblems(raw); }
    catch (err) { rangeError = (err as Error).message; }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    const form = new FormData(event.currentTarget);
    const title = String(form.get('title')).trim();
    if (!title) return setError('숙제 제목을 입력해 주세요.');
    if (!recipients.length || recipients.length > 100) return setError('수강생 1~100명을 선택해 주세요.');
    if (rangeError || !problems.length) return setError(rangeError || '문제 번호를 입력해 주세요.');
    let due_at, answer_key;
    try {
      due_at = parseDue(String(form.get('due')), Date.now());
      answer_key = answerKey(kind, problems, answers, settings);
    } catch (err) { return setError((err as Error).message); }
    try {
      await run('assign', {subject, title, enrollment_ids: recipients, due_at,
        instructions: String(form.get('instructions')).trim(), kind, problems, answer_key});
      close();
    } catch { /* 저장 오류는 운영실의 공통 메시지로 안내한다. */ }
  }

  return <form className="panel stack" onSubmit={submit}>
    <div className="row">
      <strong>{subject === 'math' ? '수학' : '영어'} 숙제 출제</strong>
      <button type="button" className="secondary" disabled={busy} onClick={close}>닫기</button>
    </div>
    {!courses.length ? <p className="help">해당 과목을 수강 중인 학생을 먼저 등록해 주세요.</p> : <>
      <div className="row">
        <label>대상 반
          <select value={group} onChange={e => {
            const next = e.target.value;
            setGroup(next);
            setChosen(next ? courses.filter(c => c.class_name === next).map(c => c.id) : []);
          }}>
            <option value="">전체 반</option>
            {groups.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>
        <button type="button" className="secondary" onClick={() =>
          setChosen(recipients.length === options.length ? [] : options.map(e => e.id))}>
          {recipients.length === options.length ? '선택 해제' : '전체 선택'}
        </button>
        <span className="pill">{recipients.length}명 선택</span>
      </div>
      <div className="fields" role="group" aria-label="숙제를 받을 학생">
        {options.map(c => <label className="check" key={c.id}>
          <input type="checkbox" checked={chosen.includes(c.id)}
            onChange={event => setChosen(event.target.checked ? [...chosen, c.id] : chosen.filter(id => id !== c.id))}/>
          {[c.code, c.name].filter(Boolean).join(' · ')}
        </label>)}
      </div>
      <label>숙제 제목<input required name="title" maxLength={120} placeholder="교재와 단원, 쪽수"/></label>
      <label>풀이 안내<textarea name="instructions" rows={2} maxLength={3000} placeholder="제출할 내용과 풀이 방법"/></label>
      <div className="fields">
        <label>마감 일시 · 한국 시간<input type="datetime-local" name="due" required defaultValue={due}/></label>
        <label>숙제 유형
          <select value={kind} onChange={e => {setKind(e.target.value as Kind); setAnswers({}); setSettings({});}}>
            <option value="photo">풀이 사진</option><option value="choice">객관식</option><option value="short">단답형</option>
            <option value="mixed">{kinds.mixed}</option>
          </select>
        </label>
      </div>
      <label>문제 번호<input required value={raw} maxLength={850} placeholder="1-5, 8, 12" onChange={e => setRaw(e.target.value)}/>
        <span className="help">{rangeError || (problems.length ? '총 '+problems.length+'문제' : '쉼표와 범위로 최대 100문제까지 입력해요.')}</span>
      </label>
      {kind !== 'photo' && problems.length > 0 && <>
        <div><strong>정답지</strong>
          <p className="help">문항별 배점은 1~100점이에요. {kind !== 'choice' && '단답형에서 인정할 답이 여럿이면 | 기호로 구분해 주세요.'}</p>
        </div>
        <div className="fields">
          {problems.map(no => {
            const item = settings[no];
            const type = kind === 'mixed' ? item?.type ?? 'choice' : kind;
            const answer = <label className="grow">{no}번 정답
              <input required autoComplete="off" maxLength={type === 'choice' ? 1 : 5009}
                inputMode={type === 'choice' ? 'numeric' : 'text'} value={answers[no] ?? ''}
                placeholder={type === 'choice' ? '1~9' : '정답 또는 정답1 | 정답2'}
                onChange={e => setAnswers({...answers, [no]: e.target.value})}/>
            </label>;
            return <div key={no} className={kind === 'mixed' ? 'item list' : ''} role="group" aria-label={`${no}번 문항`}>
              <div className="row">
                {kind === 'mixed' ? <label className="grow">{no}번 유형
                  <select value={type} onChange={e => {
                    setSettings({...settings, [no]: {...item, type: e.target.value as ItemType}});
                    setAnswers({...answers, [no]: ''});
                  }}>
                    <option value="choice">{kinds.choice}</option>
                    <option value="short">{kinds.short}</option>
                  </select>
                </label> : answer}
                <label style={{width: 82}}>배점
                  <input type="number" inputMode="numeric" required min={1} max={100} step={1}
                    aria-label={`${no}번 배점`} value={item?.points ?? '1'}
                    onChange={e => setSettings({...settings, [no]: {...item, points: e.target.value}})}/>
                </label>
              </div>
              {kind === 'mixed' && answer}
            </div>;
          })}
        </div>
      </>}
      {error && <p role="alert" className="error">{error}</p>}
      <button className="primary" disabled={busy || !recipients.length}>{recipients.length}명에게 숙제 출제</button>
    </>}
  </form>;
}

const statuses = ['전체','미제출','채점 대기','채점 완료'] as const;
const percent = (value: number | null) => value === null ? '—' : value+'%';

function Overview(props: OfficeProps) {
  const {data, subject, busy} = props;
  const [adding, setAdding] = useState(false);
  const [student, setStudent] = useState('');
  const [status, setStatus] = useState<typeof statuses[number]>('전체');
  const courses = data.enrollments.filter(e => e.subject === subject);
  const people = new Map(courses.map(e => [e.student_id, [e.code,e.name].filter(Boolean).join(' · ')]));
  const roster = new Map(courses.filter(e => !student || e.student_id === student).map(e => [e.id,e]));
  const activeStudents = new Set(data.students.filter(s => s.status === 'active').map(s => s.id));
  const tasks = visibleHomework(data.assignments, roster, activeStudents);
  const rows = tasks.filter(task => status === '전체' || status === assignmentStatus(task));
  const now = Date.now();
  const stats = homeworkStats(tasks, now);

  return <div className="stack">
    {adding ? <Composer {...props} close={() => {setAdding(false); setStudent(''); setStatus('전체');}}/> :
      <div className="row">
        <button className="primary" disabled={busy} onClick={() => setAdding(true)}><Plus size={17}/> 새 숙제</button>
      </div>}
    <section className="panel stack">
      <label>학생별 통계
        <select value={student} onChange={e => setStudent(e.target.value)}>
          <option value="">전체 학생</option>
          {[...people].map(([id, label]) => <option value={id} key={id}>{label}</option>)}
        </select>
      </label>
      <div className="grid2">
        <div>제출률 <strong>{percent(stats.submissionRate)}</strong><p>{stats.submitted} / {stats.eligible}건 제출 · 지각 {stats.late}건</p></div>
        <div>정답률 <strong>{percent(stats.accuracy)}</strong><p>{stats.correct} / {stats.problems}문항 정답</p></div>
      </div>
      <p className="help">제출률은 마감 전이거나 수강을 중단한 학생의 미제출 건을 빼고 계산해요. 정답률은 채점한 문항 수 기준이에요.</p>
    </section>
    <div className="segmented" role="group" aria-label="숙제 상태">
      {statuses.map(filter => <button key={filter} aria-pressed={status === filter} onClick={() => setStatus(filter)}>
        {filter} {filter === '전체' ? tasks.length : tasks.filter(a => assignmentStatus(a) === filter).length}
      </button>)}
    </div>
    <div className="list">
      {!rows.length && <p className="empty-state">조건에 맞는 숙제가 없어요.</p>}
      {rows.map(task => <article className="item" key={task.id}>
        <div className="stack">
          <div className="row">
            <strong>{task.title}</strong>
            <span className="pill">{assignmentStatus(task)}</span>
            {!task.submitted_at && Date.parse(task.due_at) <= now && <span className="error">마감 지남</span>}
          </div>
          <p>{people.get(roster.get(task.enrollment_id)!.student_id)} · {kinds[task.kind]} · {kst(task.due_at).replace('T',' ')} 마감</p>
          {task.submitted_at && <p className="help">{submissionText(task)}</p>}
          {task.graded_at && <div className="row">
            <strong>{scoreText(task)}</strong>
            <span className="pill">{hasFeedback(task) ? '코멘트 작성' : '코멘트 미작성'}</span>
          </div>}
          <details><summary>{problemRanges(task.problems)}번 · {task.problems.length}문제</summary>
            {task.instructions && <p style={{whiteSpace:'pre-wrap'}}>{task.instructions}</p>}
            {task.graded_at && <p>{task.wrong.length ? '오답 '+problemRanges(task.wrong)+'번' : '모두 정답'}</p>}
            {hasFeedback(task) && <p style={{whiteSpace:'pre-wrap'}}>{task.feedback}</p>}
          </details>
        </div>
      </article>)}
    </div>
  </div>;
}

export default function Assignments(props: OfficeProps) {
  return <Overview key={props.subject} {...props}/>;
}
