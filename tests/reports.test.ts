import test from 'node:test';
import assert from 'node:assert/strict';
import {linesOf, rangeOf, titleOf, type Report} from '../lib/reports';

const report: Report = {id: '1', period: 'week', period_start: '2026-12-28', period_end: '2027-01-03', note: '', subjects: {}, comments: []};
const none = {assigned: 1, submitted: 0, late: 0, graded: 0, questions: 0, correct: 0, earned: null, total: null};

test('기간은 시간대와 관계없이 저장된 날짜로 보인다', () => {
  assert.equal(rangeOf(report), '12월 28일 ~ 1월 3일');
  assert.equal(titleOf(report), '주간 리포트');
  assert.equal(titleOf({...report, period: 'month', period_start: '2027-01-01', period_end: '2027-01-31'}), '1월 월간 리포트');
});

test('숙제가 없으면 0%로 보이지 않고, 있으면 과목별로 요약한다', () => {
  assert.deepEqual(linesOf(report), []);
  assert.deepEqual(linesOf({...report, subjects: {math: {assigned: 3, submitted: 2, late: 1, graded: 1, questions: 5, correct: 2, earned: 0, total: 10}, english: none}}), [
    {subject: '영어', rate: '제출률 0%', details: ['숙제 1개 중 0개 제출']},
    {subject: '수학', rate: '제출률 67%', details: ['숙제 3개 중 2개 제출 (기한 뒤 제출 1개)', '5문제 중 2문제 정답', '답 입력 숙제 10점 중 0점', '채점 기다리는 숙제 1개']},
  ]);
});
