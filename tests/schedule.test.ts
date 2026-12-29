import test from 'node:test';
import assert from 'node:assert/strict';
import {seoulDay, type HomeworkItem} from '../lib/homework';
import {dueAll, schedule, urgentFirst, weekDays, weekOf} from '../lib/schedule';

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
