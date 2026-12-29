import test from 'node:test';
import assert from 'node:assert/strict';
import {isLate, pickChild, type ChildStatus, type StatusItem} from '../lib/status';

const item: StatusItem = {id: '1', title: 't', subject: 'math', due_at: '2027-01-05T13:00:00Z', submitted_at: null, graded: false,
  count: 1, correct: 1, earned: null, total: null, commented: false};
const children: ChildStatus[] = [{id: 'a', name: '테스트학생1', homework: [item]}, {id: 'b', name: '테스트학생2', homework: []}];

test('주소의 자녀를 열고, 모르는 자녀나 여러 값이면 첫 자녀를 연다', () => {
  assert.equal(pickChild(children, 'b')?.id, 'b');
  for (const id of [undefined, 'c', ['b', 'a']]) assert.equal(pickChild(children, id)?.id, 'a');
  assert.equal(pickChild([], 'a'), undefined);
});

test('기한을 넘겨 낸 숙제만 기한 뒤 제출이다', () => {
  assert.equal(isLate(item), false);
  assert.equal(isLate({...item, submitted_at: item.due_at}), false);
  assert.equal(isLate({...item, submitted_at: '2027-01-05T13:00:01Z'}), true);
});
