import assert from 'node:assert/strict';
import test from 'node:test';
import {sample, editSample} from '../lib/office/sample';
import {rpcFor} from '../lib/office/policy';
import {parentInviteUrl, studentAccess, studentCode, subjectStudents} from '../lib/office/students';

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

test('학생 로그인 링크는 K2의 10자리 원본만 프래그먼트로 보낸다', () => {
  const code = '12345ABCDE';
  const {display, url} = studentAccess('https://example.invalid/office?tab=students', code);
  assert.equal(display, '12345-ABCDE');
  assert.equal(url, 'https://example.invalid/start#code='+code);
  for (const value of [null,undefined,'S01','12345ABCD','12345ABCDO','12345ABCDU','12345ABCDE&x']) {
    assert.throws(() => studentAccess('https://example.invalid', value));
  }
  assert.equal(rpcFor('reissue'), 'office_students');
  assert.equal(rpcFor('issue'), undefined);
  assert.equal(rpcFor('family'), undefined);
});

test('재발급은 관리자와 동의한 보호자가 연결된 재원생만 가능하며 미리보기 데이터에 코드를 남기지 않는다', () => {
  const d = sample('owner');
  const target = {student_id: d.guardians[0].student_id};
  const before = JSON.stringify(d);
  const result = editSample(d, 'reissue', target) as {login_code:string};
  assert.match(result.login_code, /^[0-9A-HJKMNP-TV-Z]{10}$/);
  assert.equal(JSON.stringify(d), before);
  const instructor = sample('english');
  assert.throws(() => editSample({...d, currentStaff: instructor.currentStaff}, 'reissue', target));
  assert.throws(() => editSample({...d, enrollments: []}, 'reissue', target));
  d.guardians[0].consented = false;
  assert.throws(() => editSample(d, 'reissue', target));
  d.guardians = [];
  assert.throws(() => editSample(d, 'reissue', target));
});

test('K17 기록이 없는 학생만 삭제하고 다른 학생은 그대로 둔다', () => {
  assert.equal(rpcFor('student.delete'), 'office_student_delete');
  const d = sample('owner');
  const [first, second] = d.students;
  assert.throws(() => editSample(d, 'student.delete', {student_id: first.id}), /종료/);
  assert.equal(d.students.length, 4);
  d.sessions = d.sessions.filter(s => s.student_id !== first.id);
  const own = d.enrollments.filter(e => e.student_id === first.id).map(e => e.id);
  d.assignments = d.assignments.filter(a => !own.includes(a.enrollment_id));
  editSample(d, 'student.delete', {student_id: first.id});
  assert.ok(!d.students.some(s => s.id === first.id));
  assert.ok(!d.enrollments.some(e => e.student_id === first.id));
  assert.ok(!d.guardians.some(g => g.student_id === first.id));
  assert.ok(d.students.some(s => s.id === second.id) && d.enrollments.some(e => e.student_id === second.id));
});
