import {useState} from 'react';
import type {OfficeProps} from '@/lib/office/model';
import type {CsTicket} from '@/lib/office/ops/types';
import {dueTicket, studentLabel, today, time} from '@/lib/office/ops/actions';
import {defaultCsAssignee} from '@/lib/office/ops/domain';
import {Editor, Options, Segments} from './Forms';

const channels = {phone:'전화',text:'문자',kakao:'카카오톡',in_person:'방문',other:'기타'};
const states = {new:'신규',in_progress:'상담 중',waiting:'답변 대기',resolved:'처리 완료'};
const stages = {inquiry:'신규 문의',consultation_scheduled:'상담 예정',consulted:'상담 완료',
  decision_pending:'등록 결정 대기',enrolled:'등록 완료',closed:'상담 종료'};

function TicketForm(props:OfficeProps & {ticket?:CsTicket;close:()=>void}) {
  const {ticket:t,data}=props;
  return <Editor {...props} action="cs.ticket.save" submit={t?'문의 수정':'문의 등록'}
    payload={v=>({...v,student_id:v.student_id||null,assignee_id:v.assignee_id||null,...(t && {id:t.id,revision:t.revision})})}>
    <label>문의 제목<input name="subject" required maxLength={200} defaultValue={t?.subject}/></label>
    <div className="fields">
      <label>연결 학생<select name="student_id" defaultValue={t?.student_id||''}>
        <option value="">미등록</option>
        {data.students.map(s=><option key={s.id} value={s.id}>{studentLabel(s)}</option>)}
      </select></label>
      <label>문의 경로<select name="channel" defaultValue={t?.channel||'phone'}><Options labels={channels}/></select></label>
      <label>담당 선생님<select name="assignee_id" defaultValue={t?t.assignee_id || '':defaultCsAssignee(data.staff,data.currentStaff)}>
        <option value="">미배정</option>{data.staff.filter(s=>s.active).map(s=><option value={s.id} key={s.id}>{s.name}</option>)}
      </select></label>
      <label>진행 상태<select name="status" defaultValue={t?.status||'new'}><Options labels={states}/></select></label>
      <label>문의자 구분<input name="contact_name" maxLength={80} autoComplete="off" defaultValue={t?.contact_name}/></label>
      <label>회신 연락처<input name="contact_phone" type="tel" maxLength={80} autoComplete="off" defaultValue={t?.contact_phone}/></label>
    </div>
    <label>상담 내용<textarea name="summary" maxLength={10000} rows={4} defaultValue={t?.summary}/></label>
  </Editor>;
}

function Ticket(props:OfficeProps & {ticket:CsTicket}) {
  const {ticket:t,data}=props;
  const [mode,setMode]=useState('');
  const close=()=>setMode('');
  const notes=data.cs_notes.filter(n=>n.ticket_id===t.id).sort((a,b)=>b.created_at.localeCompare(a.created_at));
  return <article className="panel stack">
    <div className="row"><strong>{t.subject}</strong><span className="pill">{states[t.status]}</span></div>
    <p>{studentLabel(data.students.find(s=>s.id===t.student_id))} · {channels[t.channel]} · {data.staff.find(s=>s.id===t.assignee_id)?.name || '미배정'} · {time(t.created_at)}</p>
    {t.summary && <p style={{whiteSpace:'pre-wrap'}}>{t.summary}</p>}
    <div className="row">
      {t.recruitment_stage && <span className="pill">{stages[t.recruitment_stage]}</span>}
      {t.follow_up_on && <span className={dueTicket(t,today())?'pill':'muted'}>다음 연락 {t.follow_up_on}</span>}
    </div>
    {notes.length>0 && <details><summary>기록 {notes.length}건</summary>
      {notes.map(n=><div key={n.id}><strong>{n.kind==='response' ? '응대 기록' : '내부 메모'} · {time(n.created_at)}</strong><p>{n.body}</p></div>)}
    </details>}
    {!mode && <div className="row">
      <button className="secondary" onClick={()=>setMode('follow')}>후속 관리</button>
      <button className="secondary" onClick={()=>setMode('note')}>기록 추가</button>
      <button className="secondary" onClick={()=>setMode('edit')}>상세 · 수정</button>
    </div>}
    {mode==='edit' && <TicketForm {...props} close={close}/>}
    {mode==='follow' && <Editor {...props} close={close} action="followup.save" submit="후속 일정 저장"
      payload={v=>({ticket_id:t.id,revision:t.revision,recruitment_stage:v.recruitment_stage||null,follow_up_on:v.follow_up_on||null})}>
      <div className="fields">
        <label>모집 단계<select name="recruitment_stage" defaultValue={t.recruitment_stage||''}>
          <option value="">선택 안 함</option><Options labels={stages}/>
        </select></label>
        <label>다음 연락일<input type="date" name="follow_up_on" defaultValue={t.follow_up_on || ''}/></label>
      </div>
      <p className="help">연락을 마쳤다면 다음 연락일을 비워 두세요.</p>
    </Editor>}
    {mode==='note' && <Editor {...props} close={close} action="cs.note.add" submit="기록 저장" payload={v=>({...v,ticket_id:t.id})}>
      <label>구분<select name="kind"><option value="internal_note">내부 메모</option><option value="response">응대 기록</option></select></label>
      <label>내용<textarea name="body" required maxLength={10000}/></label>
      <p className="help">상담 이력에만 저장돼요. 상대방에게 메시지가 전송되지 않아요.</p>
    </Editor>}
  </article>;
}

export default function Contacts(props:OfficeProps) {
  const {data}=props;
  const [adding,setAdding]=useState(false);
  const [filter,setFilter]=useState('all');
  const [q,setQ]=useState('');
  const due=data.cs_tickets.filter(t=>dueTicket(t,today()));
  const rows=(filter==='due' ? due : data.cs_tickets)
    .filter(t=>filter!=='open'||t.status!=='resolved')
    .filter(t=>[t.subject,t.summary,studentLabel(data.students.find(s=>s.id===t.student_id))].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a,b)=>filter==='due'?a.follow_up_on!.localeCompare(b.follow_up_on!):b.updated_at.localeCompare(a.updated_at));
  return <div className="stack">
    <section className="panel stack">
      <div className="row"><h2>상담 및 후속 연락</h2>
        {!adding && <button className="primary" onClick={()=>{setQ('');setFilter('all');setAdding(true);}}>문의 등록</button>}
      </div>
      {adding ? <TicketForm {...props} close={()=>setAdding(false)}/> : <>
        <Segments labels={{all:'전체',open:'처리 중',due:'연락 필요 '+due.length}} value={filter} onChange={setFilter}/>
        <input type="search" aria-label="문의 검색" placeholder="학생 코드, 제목, 상담 내용 검색" value={q} onChange={e=>setQ(e.target.value)}/>
      </>}
    </section>
    {rows.map(ticket=><Ticket {...props} key={ticket.id+'-'+ticket.revision} ticket={ticket}/>)}
    {!rows.length && <p className="empty-state">해당하는 문의가 없어요.</p>}
  </div>;
}
