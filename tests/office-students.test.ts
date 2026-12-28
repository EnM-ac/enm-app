import assert from 'node:assert/strict';
import test from 'node:test';
import {parentInviteUrl, studentCode, subjectStudents} from '../lib/office/students';

test('S3 학생 코드는 F1 형식을 따르고 앞의 0을 유지한다', () => {
  assert.equal(studentCode(' s01 '), 'S01');
  assert.equal(studentCode('S1234'), 'S1234');
  for (const value of ['S1', '', 'S01-2', 'M12', 'S12345']) {
    assert.throws(() => studentCode(value));
  }
});

test('S3 학부모 초대에는 코드와 반과 임의 토큰만 넣고 서버 요청 URL에 남기지 않는다', () => {
  const item = {code: 'S01', class_name: 'A & B+반', token: 'f'.repeat(64), name: '테스트학생1'};
  const link = new URL(parentInviteUrl('https://example.invalid', item));
  assert.equal(link.pathname, '/join');
  assert.equal(link.search, '');
  assert.deepEqual(Object.fromEntries(new URLSearchParams(link.hash.slice(1))), {
    student: 'S01', class: item.class_name, invite: item.token,
  });
  assert.throws(() => parentInviteUrl(link.origin, {...item, token: ''}));
  assert.throws(() => parentInviteUrl(link.origin, {...item, class_name: ' '}));
});

test('S3 과목별 목록은 중복 수강을 한 명으로 세고 미배정 학생은 관리자에게만 표시한다', () => {
  const students = [{id: 'S01'}, {id: 'S02'}, {id: 'S03'}];
  const enrollments = [
    {student_id: 'S01', subject: 'math', status: 'ended'},
    {student_id: 'S01', subject: 'math', status: 'active'},
    {student_id: 'S02', subject: 'english', status: 'active'},
  ] as const;
  const math = subjectStudents(students, [...enrollments], 'math', false);
  assert.deepEqual(math.map(r => r.student.id), ['S01']);
  assert.equal(math[0].enrollment?.status, 'active');
  assert.deepEqual(subjectStudents(students, [...enrollments], 'english', true).map(r => r.student.id), ['S02','S03']);
});
