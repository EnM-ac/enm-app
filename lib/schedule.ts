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
