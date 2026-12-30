import test from 'node:test';
import assert from 'node:assert/strict';
import {linesOf, rangeOf, summaryOf, titleOf, type Report} from '../lib/reports';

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

test('최근 리포트는 과목을 합쳐 제출, 채점 대기, 맞은 문제를 센다', () => {
  const math = {assigned: 3, submitted: 3, late: 1, graded: 2, questions: 5, correct: 4, earned: 0, total: 10};
  assert.deepEqual(summaryOf({...report, subjects: {math, english: none}}), {
    assigned: 4, submitted: 3, missing: 1, late: 1, waiting: 1, questions: 5, correct: 4, rate: 75,
    subjects: [{subject: 'english', score: '채점된 숙제 없음', points: false}, {subject: 'math', score: '0/10점', points: true}],
  });
});

test('점수가 없으면 맞은 문제를, 문제 수도 없으면 채점된 숙제가 없다고 쓴다', () => {
  const score = (more: object) => summaryOf({...report, subjects: {math: {...none, submitted: 1, graded: 1, questions: 5, correct: 4, ...more}}})?.subjects[0].score;
  assert.equal(score({earned: 7, total: 10}), '7/10점');
  assert.equal(score({earned: null, total: null}), '4/5문제');
  assert.equal(score({earned: 0, total: 0}), '4/5문제');
  assert.equal(score({questions: 0, correct: 0}), '채점된 숙제 없음');
});

test('숙제가 0개인 리포트에는 요약이 없다', () => {
  assert.equal(summaryOf(report), null);
  assert.equal(summaryOf({...report, subjects: {math: {...none, assigned: 0}}}), null);
});
