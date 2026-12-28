import assert from 'node:assert/strict';
import test from 'node:test';
import {noticeRecipients, publication} from '../lib/office/notices';

test('S6 전 과목 수신 인원은 중복을 빼고 재원 중인 수강생만 센다', () => {
  const students = ['S01','S02','S03','S04'].map((code, i) => ({
    id: code, code, name: '테스트학생' + (i + 1), status: i === 2 ? 'paused' as const : 'active' as const,
    class_name: '기초반',
  }));
  const enrollments = [
    {student_id: 'S01', subject: 'math', status: 'active'},
    {student_id: 'S01', subject: 'english', status: 'active'},
    {student_id: 'S02', subject: 'english', status: 'active'},
    {student_id: 'S03', subject: 'math', status: 'active'},
    {student_id: 'S04', subject: 'math', status: 'ended'},
  ] as const;
  assert.deepEqual(noticeRecipients(students, [...enrollments], 'math').map(s => s.code), ['S01']);
  assert.deepEqual(noticeRecipients(students, [...enrollments], null).map(s => s.code), ['S01', 'S02']);
});

test('S6 대상을 바꾸면 이전에 선택한 반이나 학생이 공지 요청에 남지 않는다', () => {
  const build = (target: 'class'|'all'|'student') => publication(target, 'english', 'S01', ' 제목 ', ' 내용 ');
  assert.deepEqual(build('all'), {target:'all', subject:null, title:'제목', body:'내용'});
  assert.equal(build('student').student_id, 'S01');
  assert.ok(!('student_id' in build('class')));
});
