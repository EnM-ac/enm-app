import test from 'node:test';
import assert from 'node:assert/strict';
import {canOpen, homeFor, isRole, menu, tabOf} from '../lib/access';

test('메뉴는 카드 K1 순서대로이고 1대1 질문이 없다', () => {
  assert.deepEqual(menu.student.map(m => m.label), ['숙제', '결과', '공지']);
  assert.deepEqual(menu.parent.map(m => m.label), ['제출 현황', '리포트', '공지']);
  assert.doesNotMatch(JSON.stringify(menu), /질문|question/i);
});

test('학생과 학부모는 자기 화면만 연다', () => {
  assert.equal(canOpen('student', 'student'), true);
  assert.equal(canOpen('parent', 'student'), false);
  assert.equal(canOpen('parent', 'parent'), true);
  assert.equal(canOpen('student', 'parent'), false);
});

test('선생님은 학부모 화면만 함께 열고, 연결 전 계정은 아무것도 열지 못한다', () => {
  for (const role of ['owner', 'teacher', 'ops', 'english_lead'] as const) {
    assert.equal(canOpen('parent', role), true);
    assert.equal(canOpen('student', role), false);
    assert.equal(homeFor(role), '/parent/status');
  }
  for (const area of ['student', 'parent'] as const) assert.equal(canOpen(area, 'unlinked'), false);
  assert.equal(homeFor('unlinked'), null);
});

test('로그인 뒤 첫 화면은 열 수 있는 화면이다', () => {
  assert.equal(homeFor('student'), '/student/homework');
  assert.equal(homeFor('parent'), '/parent/status');
});

test('모르는 역할과 없는 메뉴는 거절한다', () => {
  for (const value of ['admin', '', null, undefined, 1, 'toString']) assert.equal(isRole(value), false);
  assert.equal(tabOf('student', 'homework')?.label, '숙제');
  assert.equal(tabOf('student', 'reports'), undefined);
  assert.equal(tabOf('office', 'homework'), undefined);
  assert.equal(tabOf('constructor', 'name'), undefined);
});
