import test from 'node:test';
import assert from 'node:assert/strict';
import {seoulDay, type HomeworkItem} from '../lib/homework';
import {agendaOf, mainOf, sortHomework, dueAll, schedule, urgentFirst, weekDays, weekOf} from '../lib/schedule';

const at = (value: string) => Date.parse(`${value}+09:00`);
const now = at('2026-12-31T12:00:00'); // 목요일
const item = (id: string, due: string, more: Partial<HomeworkItem> = {}): HomeworkItem =>
  ({id, title: id, subject: 'math', due_at: new Date(at(due)).toISOString(), submitted_at: null, graded: false, kind: 'photo', open: true, ...more});
const ids = (items: HomeworkItem[]) => items.map(i => i.id);

test('이번 주는 서울 시각으로 월요일부터 일요일까지다', () => {
  const week = weekOf(now);
  assert.equal(week.length, 7);
  assert.equal(week[0], seoulDay(at('2026-12-28T00:00:00')));
  assert.equal(week[6], seoulDay(at('2027-01-03T23:59:59')));
  assert.deepEqual(weekOf(at('2027-01-03T23:59:00')), week);
  assert.deepEqual(weekOf(at('2026-12-28T00:00:00')), week);
  assert.equal(weekOf(at('2027-01-04T00:00:00'))[0], week[0] + 7);
});

test('요일 줄은 해가 바뀌어도 날짜와 오늘이 맞다', () => {
  const days = weekDays(now);
  assert.equal(days.map(d => `${d.name}${d.date}`).join(' '), '월28 화29 수30 목31 금1 토2 일3');
  assert.deepEqual(days.filter(d => d.today).map(d => d.name), ['목']);
  assert.equal(weekDays(at('2027-01-01T00:00:00')).find(d => d.today)?.date, 1);
});

test('화면 전체 상태는 임박이 먼저이고, 닫힌 숙제는 세지 않는다', () => {
  const soon = item('soon', '2026-12-31T22:00:00'), late = item('late', '2026-12-30T22:00:00'), calm = item('calm', '2027-01-03T22:00:00');
  assert.equal(dueAll([late, calm, soon], now), 'soon');
  assert.equal(dueAll([calm, late], now), 'late');
  assert.equal(dueAll([calm], now), undefined);
  assert.equal(dueAll([{...late, open: false}], now), undefined);
});

test('일정에는 지난 미제출 전부와 앞으로 낼 숙제를 기한 순서로 넣는다', () => {
  const {ahead, handed} = schedule([
    item('next-week', '2027-01-08T22:00:00'), item('today', '2026-12-31T22:00:00'), item('old', '2026-11-02T22:00:00'),
    item('closed', '2026-12-29T22:00:00', {open: false}),
    item('sun', '2026-12-30T22:00:00', {submitted_at: new Date(at('2026-12-27T23:59:59')).toISOString()}),
    item('mon', '2026-12-20T22:00:00', {submitted_at: new Date(at('2026-12-28T00:00:00')).toISOString()}),
    item('wed', '2027-01-20T22:00:00', {submitted_at: new Date(at('2026-12-30T10:00:00')).toISOString(), graded: true}),
  ], now);
  assert.deepEqual(ids(ahead), ['old', 'closed', 'today', 'next-week']);
  assert.deepEqual(ids(handed), ['wed', 'mon']);
});

test('확인할 숙제는 최근에 지난 것부터, 그다음 기한이 가까운 임박 순서다', () => {
  assert.deepEqual(ids(urgentFirst([
    item('soon2', '2027-01-01T09:00:00'), item('late9', '2026-12-22T22:00:00'), item('calm', '2027-01-03T22:00:00'),
    item('soon1', '2026-12-31T22:00:00'), item('late1', '2026-12-30T22:00:00'),
  ], now)), ['late1', 'late9', 'soon1', 'soon2']);
});

const plain = (id: string, due: string, more: object = {}) => ({id, due_at: new Date(`${due}:00+09:00`).toISOString(), submitted_at: null as string | null, graded: false, open: true, ...more});
const wednesday = Date.parse('2026-12-30T12:00:00+09:00');
const joined = (items: {id: string}[]) => items.map(item => item.id).join('');

test('남은 숙제는 기한과 상관없이 낼 수 있는 미제출 전체이고, 이번 주는 서울 월~일의 기한으로 센다', () => {
  const sent = {submitted_at: '2026-12-29T03:00:00Z'};
  const {left, closed, finished, week} = sortHomework([
    plain('a', '2027-01-10T22:00'), plain('b', '2026-12-20T22:00'), plain('c', '2027-01-03T23:59'), plain('d', '2026-12-28T00:00', sent),
    plain('e', '2027-01-04T00:00', {submitted_at: '2026-12-30T01:00:00Z'}), plain('f', '2026-12-27T23:59', {...sent, graded: true}),
    plain('g', '2026-12-30T22:00', {open: false}), plain('h', '2026-12-29T22:00', {submitted_at: '2026-12-28T03:00:00Z', graded: true, open: false}),
  ], wednesday);
  assert.deepEqual([joined(left), joined(closed), joined(finished)], ['bca', 'g', 'edfh']);
  // c(일요일 밤), d(월요일 0시), h(닫혔지만 낸 숙제). 닫힌 미제출 g는 세지 않는다.
  assert.deepEqual(week, {done: 2, total: 3});
  assert.deepEqual(sortHomework([], wednesday).week, {done: 0, total: 0});
});

test('큰 카드는 가장 급한 임박, 가장 최근에 지난 것, 가장 가까운 기한 순서로 고른다', () => {
  const later = plain('n', '2027-01-02T22:00'), old = plain('o', '2026-12-20T22:00'), recent = plain('r', '2026-12-29T22:00');
  const soon = plain('s', '2026-12-30T20:00'), next = plain('t', '2026-12-31T10:00');
  const pick = (...items: ReturnType<typeof plain>[]) => mainOf(sortHomework(items, wednesday).left, wednesday)?.id;
  assert.deepEqual([pick(old, later, next, recent, soon), pick(later, old, recent), pick(plain('z', '2027-01-09T22:00'), later), pick()], ['s', 'r', 'n', undefined]);
});

test('고등학생 묶음: 지난 숙제, 오늘까지, 다가오는 숙제. 내일 아침이 기한이면 임박이어도 다가오는 숙제다', () => {
  const {left} = sortHomework([plain('t', '2026-12-31T10:00'), plain('s', '2026-12-30T23:59'), plain('r', '2026-12-30T09:00'), plain('n', '2027-01-02T22:00')], wednesday);
  const {late, today, ahead} = agendaOf(left, wednesday);
  assert.deepEqual([late, today, ahead].map(joined), ['r', 's', 'tn']);
});
