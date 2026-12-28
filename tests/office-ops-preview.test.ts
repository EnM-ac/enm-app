import assert from 'node:assert/strict';
import test from 'node:test';
import {sample} from '../lib/office/sample';
import {applyOperation} from '../lib/office/ops/preview';
import {billingSummary} from '../lib/office/ops/billing';

test('운영실 체험 화면은 시간표에서 출결·보강·수업일지까지 한 회차로 이어진다',()=>{
  const data=sample('math');
  const enrollment_id=data.enrollments[0].id;
  const slots={enrollment_id,mode:'offline',repeat_count:2,starts_at:'2090-01-01T00:00:00Z',ends_at:'2090-01-01T01:00:00Z'};
  const n=data.sessions.length;
  applyOperation(data,'session.bulk',slots);
  assert.equal(data.sessions.length,n+2);
  assert.throws(()=>applyOperation(data,'session.bulk',slots),/겹쳐/);
  const first=data.sessions[n];
  applyOperation(data,'session.save',{...slots,id:first.id,revision:1,mode:'online'});
  assert.equal(first.mode,'online');
  const absence={id:first.id,status:'absent',consume_credit:false};
  assert.throws(()=>applyOperation(data,'session.attendance',{...absence,revision:1}),/변경/);
  applyOperation(data,'session.attendance',{...absence,revision:2});
  applyOperation(data,'learning.makeup.save',{session_id:first.id,status:'discussing',revision:0});
  assert.equal(data.makeup_followups[0].status,'discussing');
  applyOperation(data,'session.makeup',{...slots,id:first.id,revision:3});
  const makeup=data.sessions[n+2];
  assert.equal(makeup.makeup_of_id,first.id);
  assert.equal(makeup.credit_id,first.credit_id);
  assert.throws(()=>applyOperation(data,'session.makeup',{...slots,id:first.id,revision:4}),/이미/);
  applyOperation(data,'session.attendance',{id:makeup.id,status:'completed',revision:1});
  assert.equal(data.lesson_credits.find(c=>c.id===first.credit_id)?.consumed_by_id,makeup.id);
  applyOperation(data,'learning.journal.save',{session_id:makeup.id,progress:'복습',revision:0});
  assert.equal(data.lesson_journals[0].progress,'복습');
});

test('미리보기에서 과목별 자료 버전과 승인 권한을 분리한다',()=>{
  const d=sample('math');
  const draft={subject:'math',title:'수학',body:'연습'};
  assert.throws(()=>applyOperation(d,'material.create',{...draft,subject:'english'}));
  applyOperation(d,'material.create',draft);
  const version=d.material_versions[0];
  applyOperation(d,'material.submit',{id:version.id});
  const approval={id:version.id,decision:'approved',review_note:''};
  assert.throws(()=>applyOperation(d,'material.review',approval));
  d.currentStaff=sample('owner').currentStaff;
  applyOperation(d,'material.review',approval);
  applyOperation(d,'material.revise',{...draft,id:d.materials[0].id,revision:1});
  assert.equal(version.status,'approved');
  assert.equal(d.material_versions[0].version,2);
  assert.equal(d.material_versions[0].status,'draft');
});

test('납부 기록을 청구에 연결하고 해제할 수 있으며 정정한 납부는 다시 연결되지 않는다',()=>{
  const d=sample('owner');
  const student_id=d.students[0].id;
  const dates={period_start:'2027-01-01',period_end:'2027-01-31',due_on:'2027-01-05'};
  applyOperation(d,'billing.invoice.save',{student_id,amount_krw:100,...dates});
  const invoice=d.billing_invoices[0];
  applyOperation(d,'billing.invoice.save',{...dates,id:invoice.id,revision:1,due_on:'2027-01-10'});
  assert.equal(invoice.due_on,'2027-01-10');
  applyOperation(d,'money.post',{student_id,kind:'payment',amount_krw:70});
  const payment_id=d.money_entries[0].id;
  const link={invoice_id:invoice.id,payment_id};
  applyOperation(d,'billing.payment.link',link);
  assert.equal(billingSummary(d,invoice).remaining,30);
  applyOperation(d,'billing.payment.unlink',{id:d.billing_payment_links[0].id,reason:'정정'});
  assert.equal(billingSummary(d,invoice).remaining,100);
  applyOperation(d,'money.reverse',{id:payment_id,note:'정정'});
  assert.throws(()=>applyOperation(d,'billing.payment.link',link));
});

test('관리자만 문의·후속 연락과 운영 기준을 저장하며 미등록 작업은 거부한다',()=>{
  const d=sample('owner');
  const ticket={subject:'수강 문의',status:'new'};
  applyOperation(d,'cs.ticket.save',ticket);
  const ticket_id=d.cs_tickets[0].id;
  applyOperation(d,'cs.note.add',{ticket_id,body:'일정 확인',kind:'internal_note'});
  applyOperation(d,'followup.save',{ticket_id,revision:1,recruitment_stage:'consulted',follow_up_on:'2027-01-04'});
  assert.equal(d.cs_notes[0].ticket_id,ticket_id);
  assert.equal(d.cs_tickets[0].follow_up_on,'2027-01-04');
  applyOperation(d,'settings.publish',{revision:1,values:{team_name:'EnM',timezone:'Asia/Seoul'}});
  assert.equal(d.settings_versions[0].revision,2);
  assert.throws(()=>applyOperation(d,'unknown',{}),/지원하지/);
  for(const action of ['cs.ticket.save','money.post','billing.invoice.save','settings.publish']){
    assert.throws(()=>applyOperation(sample('english'),action,{}),/관리자/);
  }
});
