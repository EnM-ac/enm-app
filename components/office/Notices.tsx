'use client';

import {useState, type FormEvent} from 'react';
import type {OfficeProps} from '@/lib/office/model';
import {noticeRecipients, publication, type Target} from '@/lib/office/notices';

const postedAt = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit',
});
const names = {math: '수학', english: '영어'};

function Compose({admin, subject, busy, data, run, close}: OfficeProps & {close: () => void}) {
  const [target, setTarget] = useState<Target>('subject');
  const [selected, setSelected] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const students = noticeRecipients(data.students, data.enrollments, target === 'all' ? null : subject);
  const classes = [...new Set(students.map(s => s.class_name).filter(Boolean))].sort();
  const count = students.filter(s => {
    if (target === 'student') return s.id === selected;
    if (target === 'class') return !!selected && s.class_name === selected;
    return true;
  }).length;

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !count || !title.trim() || !body.trim()) return;
    if (target === 'all' && (!admin || !window.confirm('영어와 수학의 모든 수강생에게 게시할까요?'))) return;
    try {
      await run('publish', publication(target, subject, selected, title, body));
      close();
    } catch { /* 운영실에서 오류를 표시하고 작성 내용은 유지한다. */ }
  }

  return <form className="panel stack" onSubmit={publish}>
    <h2>공지 쓰기</h2>
    <div className="grid2">
      <label>게시 대상<select value={target} onChange={e => {setSelected(''); setTarget(e.target.value as Target);}}>
        <option value="subject">{names[subject]} {admin ? '전체' : '담당 수강생 전체'}</option>
        <option value="class">반 선택</option>
        <option value="student">학생 선택</option>
        {admin && <option value="all">전 과목 전체</option>}
      </select></label>
      {target === 'class' && <label>반<select value={selected} required onChange={e => setSelected(e.target.value)}>
        <option value="">반을 선택해 주세요</option>
        {classes.map(name => <option key={name} value={name}>{name}</option>)}
      </select></label>}
      {target === 'student' && <label>학생<select value={selected} required onChange={e => setSelected(e.target.value)}>
        <option value="">학생을 선택해 주세요</option>
        {students.map(s => <option value={s.id} key={s.id}>{s.code} {s.name}</option>)}
      </select></label>}
    </div>
    <label>제목<input name="title" required maxLength={120} value={title} onChange={e => setTitle(e.target.value)}/></label>
    <label>내용<textarea name="body" rows={5} required maxLength={5000} value={body} onChange={e => setBody(e.target.value)}/></label>
    <p aria-live="polite">대상 학생 {count}명과 연결된 학부모가 볼 공지예요.</p>
    <div className="row">
      <button className="primary" disabled={busy || !count || !title.trim() || !body.trim()}>공지 게시</button>
      <button type="button" className="secondary" disabled={busy} onClick={close}>취소</button>
    </div>
  </form>;
}

function Board(props: OfficeProps) {
  const {subject, data, admin} = props;
  const [writing, setWriting] = useState(false);
  const items = data.notices.filter(n => n.subject === subject || (admin && n.subject === null));
  return <div className="stack">
    {writing ? <Compose {...props} close={() => setWriting(false)}/> :
      <div className="row">
        <span className="muted">게시한 공지 {items.length}건</span>
        <button className="primary" onClick={() => setWriting(true)}>공지 쓰기</button>
      </div>}
    {!items.length && !writing && <p className="empty-state">아직 게시한 공지가 없어요.</p>}
    {items.map(n => <article key={n.id} className="panel stack">
      <div className="row">
        <span className="pill">{n.subject ? names[n.subject] : '전 과목'} · 학생 {n.count}명</span>
        <time className="muted" dateTime={n.published_at}>{postedAt.format(new Date(n.published_at))}</time>
      </div>
      <strong>{n.title}</strong>
      <p style={{whiteSpace:'pre-wrap', overflowWrap:'anywhere'}}>{n.body}</p>
    </article>)}
  </div>;
}

export default function Notices(props: OfficeProps) {
  return <Board key={props.subject + props.data.currentStaff.id} {...props}/>;
}
