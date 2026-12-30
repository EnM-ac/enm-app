'use client';

import {useState, type FormEvent} from 'react';
import type {OfficeProps} from '@/lib/office/model';
import {reportNote, reportQueue, reportSummary, type Report} from '@/lib/office/reports';

function TeacherNote({report, data, busy, run}: OfficeProps & {report: Report}) {
  const student = data.students.find(s => s.id === report.student_id);
  const summaries = reportSummary(report);
  const [note, setNote] = useState(report.teacher_note);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    let value;
    try { value = reportNote(note); }
    catch (e) { setError((e as Error).message); return; }
    try { await run('note', {id: report.id, revision: report.revision, teacher_note: value}); }
    catch { /* 요청 오류는 운영실에서 표시한다. */ }
  }

  return <form className="panel stack" onSubmit={submit}>
    <div className="row">
      <strong>{student?.name ?? '학생'} {student?.code}</strong>
      <span className="pill">{report.period === 'week' ? '주간' : '월간'}</span>
      {report.subject === null && <span className="pill">통합</span>}
      <span className="muted">{report.published_at ? '발행됨' : '발행 전'}</span>
    </div>
    <p>{report.period_start} ~ {report.period_end}</p>
    {summaries.length > 0 && <div className="list" role="group" aria-label="발행 당시 과목별 숙제 요약">
      {summaries.map(row => <div key={row.subject} className="item list">
        <div className="row">
          <strong>{row.label}</strong>
          <span>{row.submitted}</span>
          <span>{row.graded}</span>
        </div>
        {row.details && <p className="muted">{row.details}</p>}
      </div>)}
    </div>}
    {report.subjects && !Object.keys(report.subjects).length &&
      <p className="help">이 기간에 집계된 숙제가 없어요.</p>}
    {report.subject === null && <p className="help">통합 리포트에는 관리자가 한 줄 의견을 남겨요.</p>}
    <label>한 줄 의견 (선택)
      <input name="teacher_note" value={note} placeholder="학부모에게 전할 학습 의견" maxLength={500}
        onChange={e => setNote(e.target.value)}/>
    </label>
    {error && <p role="alert" className="error">{error}</p>}
    <div className="row">
      <button className="primary" disabled={busy || note.trim() === report.teacher_note}>
        {report.teacher_note && !note.trim() ? '의견 지우기' : '의견 저장'}
      </button>
      <span className="muted">{note.length} / 500</span>
    </div>
  </form>;
}

export default function Reports(props: OfficeProps) {
  const [pending, setPending] = useState(true);
  const {data, subject, admin} = props;
  const reports = reportQueue(data.reports, subject, admin, false);
  const waiting = reports.filter(r => !r.teacher_note.trim());
  const visible = pending ? waiting : reports;
  return <div className="stack">
    <p>주간은 일요일, 월간은 말일에 의견이 없어도 발행돼요. 발행 후에도 의견을 수정할 수 있어요.</p>
    <div className="segmented" role="group" aria-label="리포트 상태">
      <button aria-pressed={pending} onClick={() => setPending(true)}>의견 대기 {waiting.length}</button>
      <button aria-pressed={!pending} onClick={() => setPending(false)}>전체 {reports.length}</button>
    </div>
    {visible.length === 0 && <p className="empty-state">
      {reports.length ? '의견을 기다리는 리포트가 없어요.' : '아직 생성된 리포트가 없어요.'}
    </p>}
    {visible.map(r => <TeacherNote key={r.id + '-' + r.revision} report={r} {...props}/>)}
  </div>;
}
