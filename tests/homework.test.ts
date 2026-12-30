import test from 'node:test';
import assert from 'node:assert/strict';
import {resultsTab} from '../lib/access';
import {dueOf, dueText, fit, seoulDay, stateOf, takesAnswers, type HomeworkItem} from '../lib/homework';
import {linesOf, scoreOf, type ResultTask} from '../lib/results';

const item: HomeworkItem = {id: '1', title: 't', subject: 'math', due_at: '2027-01-05T13:00:00Z', submitted_at: null, graded: false, kind: 'photo', open: true};
const result: ResultTask = {
  id: '1', title: 't', subject: 'math', submitted_at: '2027-01-05T13:00:00Z', graded_at: '2027-01-05T13:00:00Z', child: null,
  count: 3, correct: 1, earned: 2, total: 10, commented: false, problems: [1, 2, 5], wrong: [2, 5], feedback: '',
  items: [{no: 1, type: 'choice', points: 2}, {no: 2, type: 'short', points: 3}, {no: 5, type: 'short', points: 5}], answers: {1: '3', 2: '틀린답'},
};
const before = Date.parse('2027-01-05T12:59:00Z');
const after = Date.parse('2027-01-05T13:01:00Z');

test('숙제 상태는 채점, 제출, 기한 순서로 정한다', () => {
  assert.equal(stateOf(item, before).label, '미제출');
  assert.equal(stateOf(item, after).tone, 'late');
  assert.equal(stateOf({...item, submitted_at: '2027-01-06T00:00:00Z'}, after).label, '제출됨');
  assert.equal(stateOf({...item, submitted_at: '2027-01-06T00:00:00Z', graded: true}, after).label, '채점 완료');
});

const due = Date.parse(item.due_at); // 2027-01-05 (화) 22:00 KST
const minute = 60_000, hour = 60 * minute, dayMs = 24 * hour;

test('24시간 전부터 기한 정각까지는 임박, 1ms라도 지나면 지남이다', () => {
  for (const [now, state, text] of [
    [due - dayMs - 1, null, ''], [due - dayMs, 'soon', '24시간 남음'], [due - 10 * hour + minute, 'soon', '9시간 남음'],
    [due - hour, 'soon', '1시간 남음'], [due - hour + 1000, 'soon', '59분 남음'], [due - minute, 'soon', '1분 남음'],
    [due - minute + 1, 'soon', '1분 미만 남음'], [due, 'soon', '1분 미만 남음'], [due + 1, 'late', '기한 지남'],
  ] as const) {
    assert.equal(dueOf(item, now), state, `${now - due}`);
    if (state) assert.equal(dueText(item.due_at, now), text);
  }
});

test('지난 날은 서울 날짜로 센다', () => {
  const at = (value: string) => dueText(item.due_at, Date.parse(value));
  assert.equal(at('2027-01-05T23:59:59+09:00'), '기한 지남');
  assert.equal(at('2027-01-06T00:00:00+09:00'), '하루 지남');
  assert.equal(at('2027-01-07T00:00:00+09:00'), '2일 지남');
  assert.equal(at('2027-01-14T12:00:00+09:00'), '9일 지남');
  assert.equal(seoulDay(Date.parse('1970-01-01T23:59:59+09:00')), 0);
  assert.equal(seoulDay(Date.parse('1970-01-02T00:00:00+09:00')), 1);
});

test('냈거나 채점됐거나 낼 수 없는 숙제는 임박도 지남도 아니다', () => {
  for (const now of [due - hour, due + dayMs]) {
    assert.equal(dueOf({...item, submitted_at: '2027-01-06T00:00:00Z'}, now), null);
    assert.equal(dueOf({...item, graded: true}, now), null);
    assert.equal(dueOf({...item, open: false}, now), null);
  }
});

test('지남은 상태 글자의 지남과 항상 같고, open이 없으면 열린 숙제로 본다', () => {
  const {open: _, ...parent} = item;
  for (const gap of [-3 * dayMs, -dayMs, -1, 0, 1, dayMs, 9 * dayMs]) {
    const now = due + gap;
    assert.equal(dueOf(item, now) === 'late', stateOf(item, now).tone === 'late');
    assert.equal(dueOf(parent, now), dueOf(item, now));
  }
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

test('배점이 있으면 점수를, 없으면 맞은 문제 수를 보여 준다', () => {
  assert.equal(scoreOf(result), '10점 중 2점');
  assert.equal(scoreOf({...result, earned: 0}), '10점 중 0점');
  assert.equal(scoreOf({...result, earned: null, total: null}), '3문제 중 1문제 정답');
});

test('문제별 결과는 낸 답과 비운 답을 구분하고, 사진 숙제에는 답을 쓰지 않는다', () => {
  assert.deepEqual(linesOf(result), [
    {no: 1, right: true, points: 2, answer: '3'},
    {no: 2, right: false, points: 3, answer: '틀린답'},
    {no: 5, right: false, points: 5, answer: '비워 둠'},
  ]);
  assert.deepEqual(linesOf({...result, items: [], answers: {}}).map(line => line.answer), [undefined, undefined, undefined]);
});

test('학부모 결과는 제출 현황 메뉴에서 연다', () => {
  assert.equal(resultsTab('student').id, 'results');
  assert.equal(resultsTab('parent').id, 'status');
});
