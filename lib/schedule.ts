import {dueOf, seoulDay, type Due, type DueItem} from './homework';

/** 이번 주 월요일부터 일요일까지의 서울 일수. 0일(1970-01-01)은 목요일이다. */
export function weekOf(now: number) {
  const today = seoulDay(now);
  return Array.from({length: 7}, (_, i) => today - (today + 3) % 7 + i);
}

/** 이번 주 요일 이름과 날짜 숫자. 서울 일수를 그대로 UTC 날짜로 읽는다. */
export const weekDays = (now: number) => weekOf(now).map((day, i) =>
  ({day, name: '월화수목금토일'[i], date: new Date(day * 86_400_000).getUTCDate(), today: day === seoulDay(now)}));

/** 학생 숙제 화면 전체의 상태. 임박이 하나라도 있으면 임박이다. */
export function dueAll(items: DueItem[], now: number): Due | undefined {
  const all = items.map(item => dueOf(item, now));
  return all.includes('soon') ? 'soon' : all.includes('late') ? 'late' : undefined;
}

const byDue = (a: DueItem, b: DueItem) => Date.parse(a.due_at) - Date.parse(b.due_at);

/** 일정: 아직 내지 않은 숙제는 기한 순서로, 이번 주에 낸 숙제는 최근 순서로. */
export function schedule<T extends DueItem>(items: T[], now: number) {
  const week = weekOf(now);
  return {
    ahead: items.filter(item => !item.submitted_at && !item.graded).sort(byDue),
    handed: items.filter(item => item.submitted_at && week.includes(seoulDay(Date.parse(item.submitted_at))))
      .sort((a, b) => Date.parse(b.submitted_at!) - Date.parse(a.submitted_at!)),
  };
}

/** 확인할 숙제: 최근에 지난 것부터, 그다음 기한이 가까운 임박. */
export function urgentFirst<T extends DueItem>(items: T[], now: number) {
  const pick = (due: Due) => items.filter(item => dueOf(item, now) === due).sort(byDue);
  return [...pick('late').reverse(), ...pick('soon')];
}

const isDone = (item: DueItem) => Boolean(item.submitted_at) || item.graded;

/** 학년별 목록이 함께 쓰는 묶음. left는 기한과 상관없이 낼 수 있는 미제출, closed는 낼 수 없게 닫힌 미제출이다.
    week는 이번 주(서울, 월~일)가 기한인 숙제의 수이고 닫힌 미제출은 세지 않는다. */
export function sortHomework<T extends DueItem>(items: T[], now: number) {
  const days = weekOf(now), counted = items.filter(item => (isDone(item) || item.open !== false) && days.includes(seoulDay(Date.parse(item.due_at))));
  return {
    left: items.filter(item => !isDone(item) && item.open !== false).sort(byDue),
    closed: items.filter(item => !isDone(item) && item.open === false).sort(byDue),
    finished: items.filter(isDone).sort((a, b) => Date.parse(b.submitted_at ?? b.due_at) - Date.parse(a.submitted_at ?? a.due_at)),
    week: {done: counted.filter(isDone).length, total: counted.length},
  };
}

/** 중학생 화면의 큰 카드: 가장 급한 임박, 없으면 가장 최근에 지난 것, 그것도 없으면 기한이 가장 가까운 것. left는 기한 순서다. */
export const mainOf = <T extends DueItem>(left: T[], now: number): T | undefined =>
  left.find(item => dueOf(item, now) === 'soon') ?? left.findLast(item => dueOf(item, now) === 'late') ?? left[0];

/** 고등학생 화면의 묶음: 기한 지난 숙제, 오늘(서울)까지, 다가오는 숙제. */
export function agendaOf<T extends DueItem>(left: T[], now: number) {
  const late = left.filter(item => dueOf(item, now) === 'late'), rest = left.filter(item => dueOf(item, now) !== 'late');
  const isToday = (item: T) => seoulDay(Date.parse(item.due_at)) === seoulDay(now);
  return {late, today: rest.filter(isToday), ahead: rest.filter(item => !isToday(item))};
}
