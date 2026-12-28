import assert from 'node:assert/strict';
import test from 'node:test';
import {scheduleTimes, dueTicket, needsMakeup, netPayment, eligiblePayments} from '../lib/office/ops/actions';
import {billingStatus, billingSummary, type BillingData, type BillingInvoice} from '../lib/office/ops/billing';
import {canApproveMaterial, reconcileLessonCredit} from '../lib/office/ops/domain';
import type {MoneyEntry, Session} from '../lib/office/ops/types';

const lesson: Session = {
  id:'a', status:'scheduled', enrollment_id:'e', student_id:'S01', teacher_id:'t', subject:'math',
  starts_at:'2027-01-11T08:00:00Z', ends_at:'2027-01-11T10:00:00Z', credit_id:'c',
  makeup_of_id:null, consumes_credit:false, settings_snapshot:{}, attendance_note:'',
  mode:'online', location:'', revision:1, created_at:'', created_by:'t',
};

test('반복 수업은 두 번째 주부터의 학생·강사 충돌도 검사하고 수정 중인 수업은 제외한다',()=>{
  const schedule=(teacher:string, student:string, id?:string) =>
    scheduleTimes('2027-01-04T17:00','2027-01-04T19:00',2,teacher,student,[lesson],id);
  assert.throws(()=>schedule('t','S02'),/겹쳐/);
  assert.throws(()=>schedule('other','S01'),/겹쳐/);
  assert.equal(schedule('other','S02').starts_at,'2027-01-04T08:00:00.000Z');
  assert.doesNotThrow(()=>schedule('t','S01','a'));
  assert.throws(()=>scheduleTimes('2027-01-04T10:00','2027-01-04T19:00',1,'t','S01',[]),/8시간/);
  assert.throws(()=>scheduleTimes('2027-01-04T10:00','2027-01-04T12:00',33,'t','S01',[]),/32회/);
});

test('결석 원수업은 보강이 잡히면 대기 목록에서 빠지고 보강 취소 시 다시 나타난다',()=>{
  const original:Session={...lesson,status:'absent',consumes_credit:true};
  const replacement:Session={...lesson,id:'b',makeup_of_id:'a',starts_at:'2027-01-12T08:00:00Z'};
  assert.equal(needsMakeup(original,{sessions:[original],makeup_followups:[]}),true);
  assert.equal(needsMakeup(original,{sessions:[original,replacement],makeup_followups:[]}),false);
  replacement.status='cancelled';
  assert.equal(needsMakeup(original,{sessions:[original,replacement],makeup_followups:[]}),true);
  assert.equal(needsMakeup(replacement,{sessions:[original,replacement],makeup_followups:[]}),false);
  replacement.status='completed';
  replacement.consumes_credit=true;
  assert.deepEqual(reconcileLessonCredit({id:'c',consumed_by_id:null},[original,replacement]),{id:'c',consumed_by_id:'a'});
});

test('자료 승인은 활성 최고 관리자의 지정 과목만 허용한다',()=>{
  const owner={active:true,role:'owner',approval_subject:'math'} as const;
  assert.equal(canApproveMaterial(owner,'math'),true);
  assert.equal(canApproveMaterial(owner,'english'),false);
  assert.equal(canApproveMaterial({...owner,role:'teacher'},'math'),false);
  assert.equal(canApproveMaterial({...owner,active:false},'math'),false);
});

test('후속 상담은 오늘과 지난 연락일을 포함하고 날짜를 지우면 사라진다',()=>{
  const due=(follow_up_on:string|null)=>dueTicket({follow_up_on},'2027-01-04');
  assert.equal(due('2027-01-03'),true);
  assert.equal(due('2027-01-04'),true);
  assert.equal(due('2027-01-05'),false);
  assert.equal(due(null),false);
});

const record=(id:string,kind:MoneyEntry['kind'],amount_krw:number,extra:Partial<MoneyEntry>={}):MoneyEntry=>({
  id,kind,amount_krw,student_id:'S01',enrollment_id:'e',occurred_on:'2027-01-01',
  method:'',note:'',reverses_id:null,created_by:'',created_at:'',...extra,
});
const charge=record('c','charge',100);
const payment=record('p','payment',100);
const refund=record('r','refund',30,{refund_of_id:'p'});
const invoice:BillingInvoice={id:'i',charge_id:'c',period_start:'2027-01-01',period_end:'2027-01-31',
  due_on:'2027-01-10',revision:1,created_by:'',created_at:'',updated_at:''};
const link={id:'l',invoice_id:'i',payment_id:'p',created_at:'',created_by:''};

test('같은 수강의 실제 남은 납부액만 청구와 연결할 수 있다',()=>{
  const data={money_entries:[charge,payment,refund,record('b','payment',60,{student_id:'S02'}),
    record('a','payment',50,{enrollment_id:'other'})],billing_payment_links:[]};
  assert.equal(netPayment(payment,data.money_entries),70);
  assert.deepEqual(eligiblePayments(data,charge,69),[]);
  assert.deepEqual(eligiblePayments(data,charge,70),[payment]);
  assert.deepEqual(eligiblePayments({...data,billing_payment_links:[link]},charge,100),[]);
  data.money_entries.push(record('x','reversal',100,{reverses_id:'p'}));
  assert.equal(netPayment(payment,data.money_entries),0);
});

test('청구 잔액은 부분 환불·정정과 납부일을 반영한다',()=>{
  const data={money_entries:[charge,payment,refund],billing_payment_links:[link],billing_invoices:[invoice]} as BillingData;
  assert.equal(billingSummary(data,invoice).remaining,30);
  assert.equal(billingStatus(data,invoice,'2027-01-10'),'부분 납부');
  assert.equal(billingStatus(data,invoice,'2027-01-11'),'기한 지남');
  data.money_entries.push(record('x','reversal',30,{reverses_id:'r'}));
  assert.equal(billingStatus(data,invoice,'2027-01-11'),'납부 완료');
  data.money_entries.push(record('y','reversal',100,{reverses_id:'c'}));
  assert.equal(billingStatus(data,invoice,'2027-01-11'),'정정된 청구');
});
