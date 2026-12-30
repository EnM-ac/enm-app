import test from 'node:test';
import assert from 'node:assert/strict';
import {answerKey, assignmentStatus, hasFeedback, homeworkScore, homeworkStats, kst, parseDue,
  parseProblems, problemRanges, scoreText, submissionText, visibleHomework, type Assignment} from '../lib/office/homework';

test('문제 번호는 범위를 확장하고 중복, 잘못된 순서와 개수 초과를 막는다', () => {
  const ids = parseProblems('8, 1 ~ 4，6–7, 9999');
  assert.deepEqual(ids,[1,2,3,4,6,7,8,9999]);
  assert.equal(problemRanges(ids),'1–4, 6–8, 9999');
  assert.equal(parseProblems('1-100').length,100);
  for (const input of ['','0','1.5','10000','10~8','1-101','1,1','1-4,3-5']) assert.throws(() => parseProblems(input));
});

test('정답지는 출제용 F1 형식만 쓰고 사진은 직접 채점한다', () => {
  assert.equal(answerKey('photo',[2],{2:'4'}), null);
  assert.deepEqual(answerKey('choice',[2],{2:'4'}), {
    version:1,items:[{no:2,type:'choice',answer:'4',points:1}],
  });
  assert.deepEqual(answerKey('short',[7],{7:' went | had gone |went'}), {
    version:1,items:[{no:7,type:'short',answer:['went','had gone'],points:1}],
  });
  for (const wrong of ['0','12','A','']) assert.throws(() => answerKey('choice',[5],{5:wrong}));
  for (const wrong of ['A|',' ','a'.repeat(501), 'a|'.repeat(10)+'b']) assert.throws(() => answerKey('short',[1],{1:wrong}));
  assert.throws(() => answerKey('choice',[3,4],{3:'1'}));
});

test('F1 혼합형 예시의 문항별 유형, 복수 인정 답, 배점을 저장한다', () => {
  const key = answerKey('mixed', [1,2], {1:'3',2:'went | had gone'}, {2:{type:'short',points:'2'}});
  assert.deepEqual(key, {
    version:1, items:[
      {no:1,type:'choice',answer:'3',points:1},
      {no:2,type:'short',answer:['went','had gone'],points:2},
    ],
  });
  assert.throws(() => answerKey('mixed',[8],{8:'10'},{8:{type:'choice'}}), /8번/);
  assert.throws(() => answerKey('mixed',[9],{9:'A|'},{9:{type:'short'}}), /9번/);
});

test('사진을 제외한 모든 문항에서 배점은 1~100의 정수만 허용한다', () => {
  for (const kind of ['choice','short','mixed'] as const) {
    assert.equal(answerKey(kind,[7],{7:'3'},{7:{points:'100'}})?.items[0].points,100);
    for (const points of ['','0','-1','1.5','101','NaN']) {
      assert.throws(() => answerKey(kind,[7],{7:'3'},{7:{points}}), /7번 배점/);
    }
  }
  assert.equal(answerKey('photo',[3],{},{3:{points:'0'}}),null);
});

test('마감은 기기 시간대와 무관하게 한국 시간으로 변환한다', () => {
  const now = Date.parse('2027-01-01T00:00:00Z');
  const due = parseDue('2027-01-01T09:15',now);
  assert.equal(due,'2027-01-01T00:15:00.000Z');
  assert.equal(kst(due),'2027-01-01T09:15');
  for (const input of ['2027-02-30T09:00','2027-01-01T09:00','2027-01-01T08:59','']) {
    assert.throws(() => parseDue(input,now));
  }
});

const task: Assignment = {
  id:'a',enrollment_id:'e',kind:'photo',title:'연습',instructions:'',created_at:'2027-01-01T00:00:00Z',
  due_at:'2027-01-04T00:00:00Z',problems:[1,2,3,4],answers:{},solution:'',submitted_at:null,
  graded_at:null,photo_count:0,wrong:[],feedback:'',revision:1,
};

test('마감 전 미제출과 미채점 문항은 각 통계의 분모에서 제외한다', () => {
  const now = Date.parse(task.due_at);
  const later = {...task,due_at:'2027-01-05T00:00:00Z'};
  const pending = {...task,submitted_at:later.due_at};
  const graded = {...task,submitted_at:task.due_at,graded_at:later.due_at,wrong:[4]};
  assert.equal(homeworkStats([later],now).submissionRate,null);
  assert.equal(homeworkStats([pending],now).accuracy,null);
  assert.deepEqual([task,pending,graded].map(assignmentStatus),['미제출','채점 대기','채점 완료']);
  assert.deepEqual(homeworkStats([later,task,pending,graded],now), {
    submitted:2,late:1,missing:1,upcoming:1,eligible:3,graded:1,problems:4,correct:3,submissionRate:66.7,accuracy:75,
  });
});

test('수강 종료·중단 뒤에는 제출 이력을 남기고 미제출과 타 수강 내역은 제외한다', () => {
  const roster = new Map([
    ['e',{student_id:'S01',status:'active' as const}],
    ['past',{student_id:'S01',status:'ended' as const}],
    ['paused',{student_id:'S02',status:'paused' as const}],
    ['inactive',{student_id:'S03',status:'active' as const}],
  ]);
  const rows = ['e','past','paused','inactive','other'].flatMap(enrollment_id => [
    {...task,enrollment_id}, {...task,enrollment_id,submitted_at:task.due_at},
  ]);
  const visible = visibleHomework(rows, roster, new Set(['S01','S02']));
  assert.deepEqual(visible.map(a=>a.enrollment_id), ['e','e','past','paused','inactive']);
  const stats = homeworkStats(visible, Date.parse(task.due_at));
  assert.equal(stats.missing,1);
  assert.equal(stats.submissionRate,80);
});

test('제출 시각은 한국 시간으로 표시하고 마감과 같은 시각에 낸 답은 지각이 아니다', () => {
  assert.equal(submissionText(task),'');
  assert.equal(submissionText({...task,submitted_at:'2027-01-04T09:00:00+09:00'}),'2027-01-04 09:00 제출');
  assert.equal(submissionText({...task,submitted_at:'2027-01-04T00:00:01Z'}),'2027-01-04 09:00 지각 제출');
});

test('K5·K7과 같이 빈 코멘트, 사진형 점수, 혼합 배점과 오답 정정을 구분한다', () => {
  const graded = {...task,submitted_at:task.due_at,graded_at:task.due_at,wrong:[2]};
  assert.equal(hasFeedback({...graded,feedback:'  '}),false);
  assert.equal(hasFeedback({...graded,feedback:'확인했어요.'}),true);
  assert.equal(scoreText(graded),'정답 3 / 4문제');
  const mixed:Assignment = {...graded,kind:'mixed',problems:[1,2,5],wrong:[2,5],items:[
    {no:1,type:'choice',points:2},{no:2,type:'short',points:3},{no:5,type:'short',points:5},
  ]};
  assert.deepEqual(homeworkScore(mixed),{earned:2,total:10,count:3,correct:1});
  assert.equal(scoreText(mixed,[5]),'점수 5 / 10점 · 정답 2 / 3문제');
  assert.equal(homeworkScore(mixed,[1,2,5]).earned,0);
  assert.equal(homeworkScore(mixed,[]).earned,10);
});
