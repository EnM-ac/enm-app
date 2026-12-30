import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import type {HomeworkTask} from '../lib/homework';
import {readGrades, solves, stageOf} from '../lib/stage';

test('학년 글자를 화면 종류로 바꾼다', () => {
  const cases = {
    lower: ['초1', '초2', '초3', '초등 3학년', '초등학교 1학년', '초', '초등', '예비초1', ' 초 3 ', '3학년(초등)', '초등 저학년', '초등 고학년'],
    upper: ['초4', '초5', '초6', '초등 6학년', '초등학교4학년', '예비 초4', '초6(예비중1)'],
    middle: ['중1', '중2', '중학교 3학년', '예비 중1', '중등'],
    high: ['고1', '고3', '고등학교 2학년', '예비고1', '예비 고1', '중3(예비고1)', '고등'],
  } as const;
  for (const [stage, grades] of Object.entries(cases)) for (const grade of grades) assert.equal(stageOf(grade), stage, grade);
});

test('맥에서 풀어 쓴 한글도 읽는다', () => assert.equal(stageOf('초5'.normalize('NFD')), 'upper'));

test('읽을 수 없는 학년은 중학생 화면이다', () => {
  for (const grade of [null, undefined, '', '  ', '3학년', 'G3', '재수', '성인', '초7', '초0', 3, {}, ['초3']]) assert.equal(stageOf(grade), 'middle', String(grade));
});

test('한 문제씩 푸는 화면은 초등의 열린 답 입력 숙제에만 쓴다', () => {
  const item: HomeworkTask = {id: '1', title: '', subject: 'math', due_at: '', submitted_at: null, graded: false, kind: 'mixed', open: true,
    instructions: '', problems: [4], items: [{no: 4, type: 'choice', points: 1}], answers: {}, photos: [], revision: 1};
  assert.deepEqual((['lower', 'upper', 'middle', 'high'] as const).map(stage => solves(stage, item)), [true, true, false, false]);
  for (const kind of ['choice', 'short'] as const) assert.equal(solves('lower', {...item, kind}), true);
  for (const more of [{kind: 'photo'}, {kind: 'legacy'}, {graded: true}, {open: false}, {items: []}] as const) assert.equal(solves('lower', {...item, ...more, items: 'items' in more ? [] : item.items}), false, JSON.stringify(more));
});

test('학년별 바탕색은 먹색 화면 규칙보다 앞에 있어 먹색이 이긴다', () => {
  const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
  assert.ok(css.lastIndexOf(':root:has([data-stage=high]){') > 0);
  assert.ok(css.lastIndexOf(':root:has([data-stage=high]){') < css.indexOf(':root:has([data-due=soon]),'));
});

test('학년 함수가 없거나 실패하거나 모양이 다르면 빈 목록이라 중학생 화면이 된다', t => {
  const log = t.mock.method(console, 'error', () => {});
  const rows = [{id: 'a', grade: '초3'}];
  assert.deepEqual(readGrades({data: rows, error: null}), rows);
  assert.deepEqual(readGrades({data: null, error: {code: 'PGRST202'}}), []);
  assert.equal(log.mock.callCount(), 0);
  assert.deepEqual(readGrades({data: rows, error: {code: '57014'}}), []);
  assert.deepEqual(log.mock.calls[0].arguments, ['학년 확인 실패', '57014']);
  for (const data of [null, undefined, {}, '초3']) assert.deepEqual(readGrades({data, error: null}), []);
  assert.equal(stageOf(readGrades({data: null, error: {code: 'PGRST202'}})[0]?.grade), 'middle');
});
