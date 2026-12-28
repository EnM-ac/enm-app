import {allowedSubjects, isAdmin, type OfficeData} from '../model';
import type {Session, MoneyEntry} from './types';
import {assertNoScheduleOverlap, buildWeeklySessions, canApproveMaterial, parseIntegerKRW, reconcileLessonCredit, utcToKstDateTime} from './domain';
import {billingSummary} from './billing';
import {eligiblePayments, netPayment, today} from './actions';

type Input = Record<string,any>;
type Row = {id:string};
const create = (d:OfficeData) => ({id:crypto.randomUUID(),created_by:d.currentStaff.id,created_at:new Date().toISOString()});
function check(value:unknown, message='입력 내용을 확인해 주세요.'):asserts value {
  if (!value) throw new Error(message);
}
function find<T extends Row>(rows:T[], id:string):T {
  const row=rows.find(x=>x.id===id);
  check(row,'대상을 찾지 못했어요.');
  return row;
}
function revision(row:{revision:number}|undefined,p:Input) {
  check((row?.revision??0)===p.revision,'다른 변경 사항을 먼저 확인해 주세요.');
  return (row?.revision??0)+1;
}
function authorizeLesson(d:OfficeData,s:Session) {
  const e=find(d.enrollments,s.enrollment_id);
  check(isAdmin(d.currentStaff)||(s.teacher_id===d.currentStaff.id && s.teacher_id===e.teacher_id &&
    s.subject===e.subject && allowedSubjects(d.currentStaff).includes(e.subject)),'담당 수업만 변경할 수 있어요.');
}
function schedule(d:OfficeData,action:string,p:Input) {
  const row=action==='session.bulk'?undefined:find(d.sessions,p.id);
  if (row) authorizeLesson(d,row);
  const e=find(d.enrollments,row?.enrollment_id??p.enrollment_id);
  check(isAdmin(d.currentStaff)||(e.teacher_id===d.currentStaff.id && allowedSubjects(d.currentStaff).includes(e.subject)));
  const next=row?revision(row,p):1;
  const called=action==='session.makeup';
  if (called) {
    check(row && !row.makeup_of_id && ['absent','cancelled'].includes(row.status),'결석·취소한 원수업만 보강할 수 있어요.');
    check(!d.sessions.some(s=>s.credit_id===row.credit_id && ['scheduled','completed'].includes(s.status)),'이미 보강이 등록됐어요.');
  } else if (row) check(row.status==='scheduled','예정된 수업만 수정할 수 있어요.');
  else check(e.status==='active','진행 중인 수강을 선택해 주세요.');
  const slots=buildWeeklySessions(utcToKstDateTime(p.starts_at),utcToKstDateTime(p.ends_at),row?1:p.repeat_count);
  const base={teacher_id:row?.teacher_id??e.teacher_id,student_id:e.student_id,subject:e.subject,enrollment_id:e.id,
    mode:p.mode,location:p.location||'',attendance_note:p.attendance_note||'',status:'scheduled' as const};
  const gap=(d.settings_versions[0]?.values.lesson_buffer_minutes || 0)*60000;
  for (const slot of slots) {
    const start=Date.parse(slot.starts_at), end=Date.parse(slot.ends_at);
    check(end-start<=8*3600000,'한 수업은 8시간까지 등록할 수 있어요.');
    assertNoScheduleOverlap({...base,id:row?.id,starts_at:new Date(start-gap).toISOString(),ends_at:new Date(end+gap).toISOString()},d.sessions);
  }
  if (row && !called) {
    Object.assign(row,slots[0],base,{revision:next});
    return;
  }
  if (row) row.revision=next;
  for (const slot of slots) {
    const stamp=create(d);
    const credit_id=row?.credit_id??crypto.randomUUID();
    if (!row) d.lesson_credits.push({id:credit_id,enrollment_id:e.id,consumed_by_id:null,created_at:stamp.created_at});
    d.sessions.push({...stamp,...slot,...base,revision:1,credit_id,makeup_of_id:row?.id??null,
      consumes_credit:false,settings_snapshot:row?.settings_snapshot??e.settings_snapshot??{}});
  }
}

function lesson(d:OfficeData,action:string,p:Input) {
  const s=find(d.sessions,action==='session.attendance'?p.id:p.session_id);
  authorizeLesson(d,s);
  if (action==='session.attendance') {
    const next=revision(s,p);
    check(['scheduled','completed','cancelled','absent'].includes(p.status));
    if (['scheduled','completed'].includes(p.status)) {
      check(!d.sessions.some(other=>other.id!==s.id && other.credit_id===s.credit_id && ['scheduled','completed'].includes(other.status)),
        '이 회차에 이미 예정되거나 완료된 수업이 있어요.');
      assertNoScheduleOverlap({...s,status:p.status},d.sessions);
    }
    s.status=p.status;
    s.consumes_credit=s.status==='completed'||(s.status==='absent' && p.consume_credit===true);
    s.attendance_note=p.attendance_note??'';
    s.revision=next;
    const credit=d.lesson_credits.find(c=>c.id===s.credit_id);
    if (credit) Object.assign(credit,reconcileLessonCredit(credit,d.sessions));
    return;
  }
  const updated={session_id:s.id,updated_at:new Date().toISOString(),updated_by:d.currentStaff.id};
  if (action==='learning.journal.save') {
    check(s.status==='completed','출석한 수업만 일지를 작성할 수 있어요.');
    const old=d.lesson_journals.find(j=>j.session_id===s.id);
    const values={...updated,revision:revision(old,p),progress:p.progress,homework:p.homework,assessment:p.assessment,next_plan:p.next_plan};
    if (old) Object.assign(old,values);
    else d.lesson_journals.push({...create(d),...values});
  } else {
    check(!s.makeup_of_id && ['absent','cancelled'].includes(s.status));
    check(['required','discussing','not_required','resolved'].includes(p.status));
    const old=d.makeup_followups.find(f=>f.session_id===s.id);
    const values={...updated,revision:revision(old,p),status:p.status,due_on:p.due_on||null,note:p.note};
    if (old) Object.assign(old,values);
    else d.makeup_followups.push({...create(d),...values});
  }
}

function material(d:OfficeData,action:string,p:Input) {
  const stamp=create(d), actor=d.currentStaff;
  if (action==='material.create'||action==='material.revise') {
    const m=action==='material.revise'?find(d.materials,p.id):{...stamp,subject:p.subject,title:p.title,updated_at:stamp.created_at,revision:1};
    check(allowedSubjects(actor).includes(m.subject) && !!p.title?.trim());
    if (action==='material.create') d.materials.unshift(m);
    else Object.assign(m,{title:p.title,revision:revision(m,p),updated_at:stamp.created_at});
    const last=d.material_versions.filter(v=>v.material_id===m.id).reduce((max,v)=>Math.max(max,v.version),0);
    d.material_versions.unshift({...create(d),material_id:m.id,version:last+1,status:'draft',body:p.body||'',file_path:p.file_path||'',
      review_note:'',reviewed_at:null,reviewed_by:null});
    return;
  }
  const v=find(d.material_versions,p.id), m=find(d.materials,v.material_id);
  check(allowedSubjects(actor).includes(m.subject));
  if (action==='material.submit') {
    check(v.status==='draft' && (isAdmin(actor)||v.created_by===actor.id),'작성한 초안만 요청할 수 있어요.');
    v.status='pending';
    return;
  }
  check(v.status==='pending' && canApproveMaterial(actor,m.subject),'과목 승인 담당을 확인해 주세요.');
  check(p.decision==='approved'||(p.decision==='changes_requested' && !!p.review_note?.trim()));
  Object.assign(v,{status:p.decision,review_note:p.review_note,reviewed_at:stamp.created_at,reviewed_by:actor.id});
}

function post(d:OfficeData,p:Input):MoneyEntry {
  find(d.students,p.student_id);
  if (p.enrollment_id) check(find(d.enrollments,p.enrollment_id).student_id===p.student_id);
  const amount=parseIntegerKRW(p.amount_krw);
  check(amount<=1000000000 && ['charge','payment','refund'].includes(p.kind));
  const source=p.kind==='refund'?find(d.money_entries,p.refund_of_id):null;
  if (source) check(source.student_id===p.student_id && netPayment(source,d.money_entries)>=amount,'환불 가능한 금액을 확인해 주세요.');
  const entry={...create(d),kind:p.kind,student_id:p.student_id,enrollment_id:source?source.enrollment_id:p.enrollment_id||null,
    amount_krw:amount,occurred_on:p.occurred_on||today(),method:p.method||'',note:p.note||'',refund_of_id:source?.id??null,reverses_id:null};
  d.money_entries.unshift(entry);
  return entry;
}

function finance(d:OfficeData,action:string,p:Input) {
  const stamp=create(d);
  if (action==='money.post') {post(d,p);return;}
  if (action==='money.reverse') {
    const original=find(d.money_entries,p.id);
    check(original.kind!=='reversal' && p.note?.trim() && !d.money_entries.some(e=>e.reverses_id===p.id));
    if (original.kind==='payment') check(netPayment(original,d.money_entries)===original.amount_krw,'먼저 환불 기록을 정정해 주세요.');
    d.money_entries.unshift({...original,...stamp,occurred_on:today(),kind:'reversal',note:p.note,reverses_id:p.id,refund_of_id:null});
    return;
  }
  if (action==='billing.invoice.save') {
    check(p.period_start && p.period_end>=p.period_start && p.due_on);
    const dates={period_start:p.period_start,period_end:p.period_end,due_on:p.due_on,updated_at:stamp.created_at};
    if (p.id) {
      const item=find(d.billing_invoices,p.id);
      Object.assign(item,dates,{revision:revision(item,p)});
    } else {
      const charge=p.charge_id?find(d.money_entries,p.charge_id):post(d,{...p,kind:'charge'});
      check(charge.kind==='charge' && !d.money_entries.some(x=>x.reverses_id===charge.id)
        && !d.billing_invoices.some(i=>i.charge_id===charge.id),'청구 기록을 다시 확인해 주세요.');
      d.billing_invoices.unshift({...stamp,...dates,charge_id:charge.id,revision:1});
    }
    return;
  }
  if (action==='billing.payment.link') {
    const invoice=find(d.billing_invoices,p.invoice_id), summary=billingSummary(d,invoice);
    check(summary.charge && eligiblePayments(d,summary.charge,summary.remaining).some(e=>e.id===p.payment_id),'연결할 수 없는 납부예요.');
    d.billing_payment_links.push({...stamp,invoice_id:invoice.id,payment_id:p.payment_id});
  } else {
    check(p.reason?.trim());
    find(d.billing_payment_links,p.id);
    d.billing_payment_links=d.billing_payment_links.filter(l=>l.id!==p.id);
  }
}

function support(d:OfficeData,action:string,p:Input) {
  const stamp=create(d);
  if (action==='cs.ticket.save') {
    const t=p.id?find(d.cs_tickets,p.id):null;
    check(p.subject?.trim(),'문의 제목을 입력해 주세요.');
    if (p.student_id) find(d.students,p.student_id);
    if (p.assignee_id) check(find(d.staff,p.assignee_id).active);
    const values={subject:p.subject,summary:p.summary||'',student_id:p.student_id||null,assignee_id:p.assignee_id||null,
      contact_name:p.contact_name||'',contact_phone:p.contact_phone||'',channel:p.channel||'other',status:p.status||'new',updated_at:stamp.created_at};
    if (t) Object.assign(t,values,{revision:revision(t,p)});
    else d.cs_tickets.unshift({...stamp,...values,revision:1,recruitment_stage:null,follow_up_on:null});
  } else {
    const t=find(d.cs_tickets,p.ticket_id);
    if (action==='cs.note.add') {
      check(p.body?.trim() && ['response','internal_note'].includes(p.kind));
      d.cs_notes.unshift({...stamp,ticket_id:t.id,kind:p.kind,body:p.body});
    } else Object.assign(t,{revision:revision(t,p),recruitment_stage:p.recruitment_stage||null,follow_up_on:p.follow_up_on||null});
    t.updated_at=stamp.created_at;
  }
}

// Only the isolated preview calls this with a disposable deep copy. Real writes go to office_core.
export function applyOperation(data:OfficeData,action:string,p:Input):unknown {
  check(data.currentStaff.active,'비활성 계정이에요.');
  switch(action) {
    case 'session.bulk': case 'session.save': case 'session.makeup': return schedule(data,action,p);
    case 'session.attendance': case 'learning.journal.save': case 'learning.makeup.save': return lesson(data,action,p);
    case 'material.create': case 'material.revise': case 'material.submit': case 'material.review': return material(data,action,p);
  }
  check(isAdmin(data.currentStaff),'관리자 전용이에요.');
  switch(action) {
    case 'money.post': case 'money.reverse': case 'billing.invoice.save':
    case 'billing.payment.link': case 'billing.payment.unlink': return finance(data,action,p);
    case 'cs.ticket.save': case 'cs.note.add': case 'followup.save': return support(data,action,p);
    case 'settings.publish': {
      check(data.currentStaff.role==='owner' && p.values?.team_name?.trim() && p.values.timezone==='Asia/Seoul');
      data.settings_versions.unshift({...create(data),revision:revision(data.settings_versions[0],p),values:p.values});
      return;
    }
    default: throw new Error('지원하지 않는 작업이에요.');
  }
}
