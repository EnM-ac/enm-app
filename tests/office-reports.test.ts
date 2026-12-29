import assert from 'node:assert/strict';
import test from 'node:test';
import {sampleReports} from '../lib/office/sample-extras';
import {reportNote, reportQueue, reportSummary, type Report} from '../lib/office/reports';

const report: Report = {
  id: 'r1', student_id: 'S01', subject: 'math', period: 'week', period_start: '2026-12-21',
  period_end: '2026-12-27', published_at: '2026-12-27T08:00:00Z', teacher_note: '', revision: 1,
};
const reports: Report[] = [
  report, {...report, id: 'r2', subject: 'english'}, {...report, id: 'r3', subject: null},
  {...report, id: 'r4', period_end: '2026-12-31', period: 'month', published_at: null, teacher_note: '학습 의견'},
];

test('S5 의견이 없는 발행 리포트도 의견 대기에 남고, 강사에게는 담당 과목만 표시한다', () => {
  assert.deepEqual(reportQueue(reports, 'math', false, true), [report]);
  assert.deepEqual(reportQueue(reports, 'math', false, false).map(r => r.id), ['r4', 'r1']);
  assert.deepEqual(reportQueue(reports, 'english', true, true).map(r => r.id), ['r2', 'r3']);
});

test('S5 의견은 비워 둘 수 있고 최대 500자 한 줄로 작성한다', () => {
  assert.equal(reportNote('   '), '');
  assert.equal(reportNote(' 한 줄 의견 '), '한 줄 의견');
  assert.throws(() => reportNote('두\n줄'));
  assert.throws(() => reportNote('가'.repeat(501)));
});

test('단일 과목 요약은 다른 과목과 사진의 배점 누락을 구분한다', () => {
  const subjects = {
    math: {assigned:3, submitted:2, graded:1, late:1, correct:0, questions:4},
    english: {assigned:1, submitted:1, graded:1, earned:0, total:6},
  };
  assert.deepEqual(reportSummary({...report, subjects}), [
    {subject:'math', label:'수학', submitted:'제출 2/3건 (67%)', graded:'채점 1/2건', details:'늦은 제출 1건 · 정답 0/4문항'},
  ]);
  assert.equal(reportSummary({...report, subjects, subject:null})[0].details, '답 입력 0/6점');
  const missing = {math: {assigned:3, submitted:0, graded:0, questions:0, correct:0}};
  assert.equal(reportSummary({...report, subjects:missing})[0].graded, '채점 대상 없음');
  assert.deepEqual(reportSummary(report), []);
  assert.deepEqual(reportSummary({...report, subjects:{}}), []);
});

test('두 과목을 듣는 학생의 같은 기간 견본 의견은 하나이며 관리자가 담당한다', () => {
  const items = sampleReports([
    {student_id:'S01',subject:'math'}, {student_id:'S01',subject:'english'}, {student_id:'S01',subject:'math'},
  ], '2026-06-01');
  assert.equal(items.length, 2);
  assert.ok(items.every(item => item.subject === null && item.period_end === '2026-05-31' && reportSummary(item).length === 2));
  assert.equal(reportQueue(items, 'math', false, false).length, 0);
  assert.deepEqual(reportQueue(items, 'english', true, true).map(item => item.period), ['month','week']);
});
