import test from 'node:test';
import assert from 'node:assert/strict';
import {dueOf, dueText, seoulDay} from '../lib/homework';
import {sampleDue, sampleHomework, sampleResults, sampleStatus} from '../lib/sample';
import {dueAll, weekOf} from '../lib/schedule';
import {isLate} from '../lib/status';

const monday = Date.parse('2026-12-28T00:00:00+09:00');
const moments = Array.from({length: 7}, (_, day) => [0.5, 10, 21.5, 23.5].map(hour => monday + (day * 24 + hour) * 3_600_000)).flat();

test('견본은 어느 요일, 어느 시각에 열어도 고른 상태로 보인다', () => {
  for (const now of moments) for (const due of ['calm', 'soon', 'late', 'both'] as const) {
    const expected = {calm: undefined, soon: 'soon', late: 'late', both: 'soon'}[due];
    const items = sampleHomework(now, due), status = sampleStatus(now, due)[0].homework;
    const label = `${new Date(now).toISOString()} ${due}`;
    assert.equal(dueAll(items, now), expected, label);
    assert.equal(dueAll(status, now), expected, label);
    for (const list of [items, status]) {
      const late = list.filter(i => dueOf(i, now) === 'late').map(i => dueText(i.due_at, now));
      const hasLate = due === 'late' || due === 'both';
      assert.equal(late.filter(t => t === '하루 지남').length, hasLate ? 1 : 0, label);
      assert.equal(late.filter(t => /일 지남$/.test(t)).length, hasLate ? 1 : 0, label);
      assert.equal(list.filter(i => dueOf(i, now) === 'soon').length, due === 'soon' || due === 'both' ? 1 : 0, label);
      assert.ok(list.some(i => !i.submitted_at && Date.parse(i.due_at) > now + 86_400_000), label);
      assert.ok(list.some(i => i.submitted_at && !i.graded) && list.some(i => i.graded), label);
      for (const i of list) if (i.submitted_at) assert.ok(Date.parse(i.submitted_at) <= now, `${label} ${i.id}`);
    }
    assert.equal(status.filter(isLate).length, 1, label);
    assert.ok(items.some(i => !i.open && !i.submitted_at && Date.parse(i.due_at) < now), label);
    const sunday = weekOf(now)[6];
    // 토요일 밤 11시부터 일요일까지는 24시간 넘게 남은 이번 주 기한을 만들 수 없다.
    if (seoulDay(now + 25 * 3_600_000) <= sunday) assert.ok(items.some(i => dueOf(i, now) === null && !i.submitted_at && i.open && seoulDay(Date.parse(i.due_at)) <= sunday), label);
  }
});

test('견본의 채점된 숙제는 견본 결과와 같은 숙제다', () => {
  const now = moments[9], results = sampleResults('parent', now);
  for (const i of sampleStatus(now, 'calm')[0].homework.filter(i => i.graded)) {
    const result = results.find(r => r.id === i.id);
    assert.deepEqual([result?.title, result?.submitted_at], [i.title, i.submitted_at]);
  }
});

test('주소의 견본 상태는 네 가지만 받는다', () => {
  assert.deepEqual(['soon', 'late', 'both', 'calm', 'x', undefined, ['soon']].map(sampleDue), ['soon', 'late', 'both', 'calm', 'calm', 'calm', 'calm']);
});
