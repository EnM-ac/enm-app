import assert from 'node:assert/strict';
import test from 'node:test';
import {reportNote, reportQueue, type Report} from '../lib/office/reports';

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
