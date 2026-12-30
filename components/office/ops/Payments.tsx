import {useState} from 'react';
import type {OfficeProps} from '@/lib/office/model';
import type {MoneyEntry} from '@/lib/office/ops/types';
import {billingStatus, billingSummary, type BillingInvoice} from '@/lib/office/ops/billing';
import {eligiblePayments, netPayment, studentLabel, subjectNames, today, won} from '@/lib/office/ops/actions';
import {parseIntegerKRW} from '@/lib/office/ops/domain';
import {Editor, Segments} from './Forms';

const kinds = {charge:'청구',payment:'납부',refund:'환불',reversal:'정정'};
function label(data:OfficeProps['data'], entry:MoneyEntry) {
  const name=studentLabel(data.students.find(s=>s.id===entry.student_id));
  const enrollment=data.enrollments.find(e=>e.id===entry.enrollment_id);
  return enrollment ? name+' · '+subjectNames[enrollment.subject] : name;
}

function Dates({invoice}: {invoice?: BillingInvoice}) {
  return <div className="fields">
    <label>청구 시작일<input type="date" name="period_start" required defaultValue={invoice?.period_start || today().slice(0,8)+'01'}/></label>
    <label>청구 종료일<input type="date" name="period_end" required defaultValue={invoice?.period_end || today()}/></label>
    <label>납부 예정일<input type="date" name="due_on" required defaultValue={invoice?.due_on || today()}/></label>
  </div>;
}

function dates(v:Record<string,string>) {
  if (v.period_end < v.period_start) throw new Error('청구 종료일이 시작일보다 빨라요.');
  return {period_start:v.period_start,period_end:v.period_end,due_on:v.due_on};
}

function NewEntry(props:OfficeProps & {kind:string; initial:string;close:()=>void}) {
  const {kind,data,initial}=props;
  const [student,setStudent]=useState(initial);
  const [prior,setPrior]=useState('');
  const [refund,setRefund]=useState('');
  const invoice=kind==='charge';
  const entries=data.money_entries.filter(e=>e.student_id===student);
  const charges=entries.filter(e=>e.kind==='charge' && !entries.some(r=>r.reverses_id===e.id)
    && !data.billing_invoices.some(i=>i.charge_id===e.id));
  const payments=entries.filter(e=>netPayment(e,entries)>0);
  const source=payments.find(p=>p.id===refund);
  const max=source ? netPayment(source,entries) : 1000000000;
  const title=invoice?'청구 등록':kind==='refund'?'환불 기록':'납부 기록';
  return <Editor {...props} action={invoice?'billing.invoice.save':'money.post'} submit={title}
    disabled={!student || (kind==='refund' && !source)} payload={v=>{
      if (invoice && prior) return {...dates(v),charge_id:prior};
      const amount=parseIntegerKRW(v.amount_krw);
      if (amount>max) throw new Error('환불 가능한 금액을 초과했어요.');
      const common={student_id:student,enrollment_id:v.enrollment_id||null,amount_krw:amount,note:v.note};
      if (invoice) return {...common,...dates(v)};
      return {...common,occurred_on:v.occurred_on,method:v.method,kind,...(kind==='refund' && {refund_of_id:refund})};
    }}>
    <strong>{title}</strong>
    <label>학생<select required value={student} onChange={e=>{setStudent(e.target.value);setPrior('');setRefund('');}}>
      <option value="">학생 선택</option>{data.students.map(s=><option key={s.id} value={s.id}>{studentLabel(s)}</option>)}
    </select></label>
    {student && <div className="stack" key={student}>
      {invoice && charges.length>0 && <label>청구 방법<select value={prior} onChange={e=>setPrior(e.target.value)}>
        <option value="">새 청구 만들기</option>
        {charges.map(c=><option key={c.id} value={c.id}>기존 청구 · {c.occurred_on} · {won(c.amount_krw)} · {label(data,c)}</option>)}
      </select></label>}
      {kind==='refund' && <label>원래 납부<select required value={refund} onChange={e=>setRefund(e.target.value)}>
        <option value="">{payments.length?'납부 선택':'환불 가능한 납부가 없어요'}</option>
        {payments.map(p=><option key={p.id} value={p.id}>{p.occurred_on} · {label(data,p)} · 환불 가능 {won(netPayment(p,entries))}</option>)}
      </select></label>}
      {!prior && <>
        <div className="fields">
          {kind!=='refund' && <label>수강<select name="enrollment_id">
            <option value="">학생 단위</option>
            {data.enrollments.filter(e=>e.student_id===student).map(e=>
              <option key={e.id} value={e.id}>{subjectNames[e.subject]} · {e.started_on}</option>)}
          </select></label>}
          <label>금액 (원)<input type="number" name="amount_krw" inputMode="numeric" required min={1} step={1} max={max}/></label>
          {!invoice && <>
            <label>처리일<input type="date" name="occurred_on" required defaultValue={today()}/></label>
            <label>결제 방법<input name="method" maxLength={80} placeholder="계좌 이체 등"/></label>
          </>}
        </div>
        <label>메모<input name="note" maxLength={1000}/></label>
      </>}
      {invoice && <Dates/>}
      <p className="help">{invoice ? (prior ? '기존 청구의 납부 일정을 추가해요.' : '청구 금액과 납부 일정을 함께 저장해요.') :
        '실제 처리한 금액을 기록해요. 앱에서 자금이 이동하지 않아요.'}</p>
    </div>}
  </Editor>;
}

function Invoice(props:OfficeProps & {invoice:BillingInvoice}) {
  const {data,invoice}=props;
  const [mode,setMode]=useState('');
  const close=()=>setMode('');
  const s=billingSummary(data,invoice);
  if (!s.charge) return null;
  const candidates=mode==='links' && s.remaining>0 ? eligiblePayments(data,s.charge,s.remaining) : [];
  return <article className="panel stack">
    <div className="row"><strong>{label(data,s.charge)} · {won(s.charge.amount_krw)}</strong>
      <span className="pill">{billingStatus(data,invoice,today())}</span></div>
    <p>납부 기한 {invoice.due_on} · {invoice.period_start} ~ {invoice.period_end}</p>
    {!s.reversed && <strong>연결 납부 {won(s.paid)} · 잔액 {won(s.remaining)}</strong>}
    {s.excess>0 && <p className="error">청구액보다 {won(s.excess)} 더 연결됐어요.</p>}
    {s.charge.note && <p>{s.charge.note}</p>}
    {mode==='dates' ? <Editor {...props} action="billing.invoice.save" submit="일정 저장" close={close}
      payload={v=>({...dates(v),id:invoice.id,revision:invoice.revision})}><Dates invoice={invoice}/></Editor> :
      <div className="row">
        <button className="secondary" onClick={()=>setMode(mode==='links'?'':'links')}>{mode==='links'?'닫기':'납부 연결 · 내역'}</button>
        {!s.reversed && <button className="secondary" onClick={()=>setMode('dates')}>일정 변경</button>}
      </div>}
    {mode==='links' && <>
      {s.payments.map(({link,payment,net,refunded,reversed})=><details key={link.id}>
        <summary>{payment.occurred_on} · {won(net)} {reversed?'(정정)':refunded?'(환불 반영)':''}</summary>
        <Editor {...props} action="billing.payment.unlink" submit="연결 해제" danger payload={v=>({id:link.id,reason:v.reason})}>
          <label>연결 해제 사유<input name="reason" required maxLength={300}/></label>
        </Editor>
      </details>)}
      {!s.payments.length && <p>연결된 납부 내역이 없어요.</p>}
      {!s.reversed && s.remaining>0 && (candidates.length ? <Editor {...props} action="billing.payment.link" submit="납부 연결" close={close}
        payload={v=>({invoice_id:invoice.id,payment_id:v.payment_id})}>
        <label>기존 납부<select required name="payment_id" defaultValue="">
          <option value="">납부 내역 선택</option>
          {candidates.map(p=><option key={p.id} value={p.id}>{p.occurred_on} · {won(netPayment(p,data.money_entries))} · {p.note || p.method}</option>)}
        </select></label>
      </Editor> : <p className="help">연결 가능한 납부가 없어요. 같은 학생과 수강에 해당하는 납부 내역을 먼저 기록해 주세요.</p>)}
    </>}
  </article>;
}

function Ledger(props:OfficeProps & {entry:MoneyEntry}) {
  const {entry:e,data}=props;
  const reversed=data.money_entries.some(r=>r.reverses_id===e.id);
  const [editing,setEditing]=useState(false);
  return <article className="panel stack">
    <div className="row"><strong>{label(data,e)} · {won(e.amount_krw)}</strong>
      <span className="pill">{kinds[e.kind]} {reversed && '· 정정됨'}</span></div>
    <p>{e.occurred_on} · {e.method} {e.note}</p>
    {!reversed && e.kind!=='reversal' && (editing ?
      <Editor {...props} action="money.reverse" submit="원거래 정정" danger close={()=>setEditing(false)} payload={v=>({id:e.id,note:v.note})}>
        <p>이 거래의 전액을 취소하고 원본과 정정 이력을 함께 보관해요.</p>
        <label>정정 사유<textarea required name="note" maxLength={3000}/></label>
      </Editor> : <div className="row"><button className="secondary" onClick={()=>setEditing(true)}>정정</button></div>)}
  </article>;
}

export default function Payments(props:OfficeProps) {
  const {data}=props;
  const [view,setView]=useState('due');
  const [kind,setKind]=useState('');
  const [student,setStudent]=useState('');
  const entries=data.money_entries.filter(e=>!student || student===e.student_id)
    .sort((a,b)=>b.occurred_on.localeCompare(a.occurred_on));
  const charges=new Set(entries.filter(e=>e.kind==='charge').map(e=>e.id));
  const invoices=data.billing_invoices.filter(i=>charges.has(i.charge_id))
    .sort((a,b)=>a.due_on.localeCompare(b.due_on));
  const pending=invoices.filter(i=>billingSummary(data,i).remaining>0);
  const overdue=pending.filter(i=>i.due_on<today());
  const shown=view==='due'?pending:view==='late'?overdue:invoices;
  const add=(newKind:string)=>{setView(newKind==='charge'?'all':'ledger');setKind(newKind);};
  return <div className="stack">
    <section className="panel stack">
      <h2>수납 관리</h2>
      {kind ? <NewEntry {...props} kind={kind} initial={student} close={()=>{setKind('');setStudent('');}}/> : <>
        <p>청구 잔액 {won(pending.reduce((sum,i)=>sum+billingSummary(data,i).remaining,0))} · 기한 경과 {overdue.length}건</p>
        <div className="row">
          <button className="primary" onClick={()=>add('charge')}>청구 등록</button>
          <button className="secondary" onClick={()=>add('payment')}>납부 기록</button>
          <button className="secondary" onClick={()=>add('refund')}>환불 기록</button>
        </div>
        <p className="help">납부 후 해당 청구에 납부 기록을 연결하면 잔액이 갱신돼요.</p>
        <select aria-label="학생 필터" value={student} onChange={e=>setStudent(e.target.value)}>
          <option value="">모든 학생</option>{data.students.map(s=><option key={s.id} value={s.id}>{studentLabel(s)}</option>)}
        </select>
        <Segments labels={{due:'미납',late:'기한 경과',all:'전체 청구',ledger:'거래 내역'}} value={view} onChange={setView}/>
      </>}
    </section>
    {!kind && (view==='ledger' ?
      entries.map(e=><Ledger {...props} key={e.id} entry={e}/>) :
      shown.map(invoice=><Invoice {...props} key={invoice.id+'-'+invoice.revision} invoice={invoice}/>))}
    {!kind && !(view==='ledger' ? entries : shown).length && <p className="empty-state">해당하는 내역이 없어요.</p>}
  </div>;
}
