import assert from 'node:assert/strict';
import test from 'node:test';
import {editSample, sample} from '../lib/office/sample';
import {assignmentStatus, hasFeedback, scoreText, submissionText} from '../lib/office/homework';

test('강사용 미리보기는 제출 직후 채점된 답 입력형과 대기 중인 사진을 구분한다', () => {
  for (const subject of ['english','math'] as const) {
    const {assignments} = sample(subject);
    const pending = assignments.filter(a => assignmentStatus(a) === '채점 대기');
    assert.deepEqual(pending.map(a => a.kind), ['photo']);
    const graded = assignments.filter(a => assignmentStatus(a) === '채점 완료');
    assert.equal(graded.length, 2);
    assert.ok(graded.every(a => a.kind === 'mixed' && !a.photo_count && a.submitted_at === a.graded_at));
    assert.equal(graded.filter(hasFeedback).length, 1);
    assert.equal(scoreText(graded.find(hasFeedback)!), '점수 4 / 4점 · 정답 3 / 3문제');
    const missing = graded.find(a => !hasFeedback(a))!;
    assert.match(submissionText(missing), /21:05 지각 제출$/);
    assert.equal(scoreText(missing), '점수 3 / 4점 · 정답 2 / 3문제');
  }
});

test('채점 완료 건의 오답과 코멘트를 수정하면 점수와 미작성 목록에 반영되고 제출 시각은 유지된다', () => {
  const data = sample('english');
  const missing = () => data.assignments.filter(a => a.graded_at && !hasFeedback(a));
  const task = missing()[0];
  const {id, revision, submitted_at} = task;
  assert.deepEqual(editSample(data,'compare',{id, revision}), {wrong:[2]});
  editSample(data,'grade',{id,revision,wrong:[],feedback:'2번도 맞는 답이에요.'});
  assert.equal(missing().length, 0);
  assert.equal(task.submitted_at, submitted_at);
  assert.equal(scoreText(task), '점수 4 / 4점 · 정답 3 / 3문제');
  assert.equal(task.revision, revision + 1);
});
