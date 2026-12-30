import test from 'node:test';
import assert from 'node:assert/strict';
import {fit, stateOf, takesAnswers, type HomeworkItem} from '../lib/homework';

const item: HomeworkItem = {id: '1', title: 't', subject: 'math', due_at: '2027-01-05T13:00:00Z', submitted_at: null, graded: false, kind: 'photo', open: true};
const before = Date.parse('2027-01-05T12:59:00Z');
const after = Date.parse('2027-01-05T13:01:00Z');

test('숙제 상태는 채점, 제출, 기한 순서로 정한다', () => {
  assert.equal(stateOf(item, before).label, '미제출');
  assert.equal(stateOf(item, after).tone, 'late');
  assert.equal(stateOf({...item, submitted_at: '2027-01-06T00:00:00Z'}, after).label, '제출됨');
  assert.equal(stateOf({...item, submitted_at: '2027-01-06T00:00:00Z', graded: true}, after).label, '채점 완료');
});

test('큰 사진은 비율을 지켜 줄이고 작은 사진은 키우지 않는다', () => {
  assert.deepEqual(fit(4032, 3024), {width: 1600, height: 1200});
  assert.deepEqual(fit(3024, 4032), {width: 1200, height: 1600});
  assert.deepEqual(fit(800, 600), {width: 800, height: 600});
  assert.deepEqual(fit(20000, 2), {width: 1600, height: 1});
});

test('답 입력형만 답을 받고 나머지는 사진을 받는다', () => {
  assert.deepEqual((['photo', 'legacy', 'choice', 'short', 'mixed'] as const).map(takesAnswers), [false, false, true, true, true]);
});
