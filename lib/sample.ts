import type {HomeworkTask} from './homework';
import type {NoticeItem} from './notices';
import type {ChildReports} from './reports';
import type {ResultTask} from './results';
import type {ChildStatus} from './status';
import type {Area} from './access';

/** 검수용 가짜 공지. 운영 배포의 /preview는 404다. */
export function sampleNotices(area: Area): NoticeItem[] {
  const parent = area === 'parent';
  return [
    {id: '1', title: '1월 첫째 주 수업 안내', subject: null, published_at: '2026-12-28T01:00:00Z', children: parent ? ['초록별', 'S02'] : [],
      body: '이번 주 수업은 평소와 같은 시간에 해요.\n연습장과 필기구를 준비해 주세요.'},
    {id: '2', title: '수학 숙제 제출 시간이 바뀌었어요', subject: 'math', published_at: '2026-12-26T09:00:00Z', children: parent ? ['초록별'] : [],
      body: '수학 숙제는 밤 10시까지 내 주세요.'},
  ];
}

const task: HomeworkTask = {
  id: '1', title: '일차함수 풀이', subject: 'math', due_at: '2099-01-05T13:00:00Z', submitted_at: null, graded: false, kind: 'photo', open: true,
  instructions: '풀이 과정이 모두 보이게 찍어 주세요.', problems: [1, 2, 3], items: [], answers: {}, photos: [], revision: 1,
};

/** 검수용 가짜 숙제. 제출 버튼은 꺼져 있다. */
export const sampleHomework: HomeworkTask[] = [
  task,
  {...task, id: '2', title: '관계대명사 복습', subject: 'english', kind: 'mixed', instructions: '3번은 단어 하나로 답해 주세요.',
    items: [{no: 1, type: 'choice', points: 1}, {no: 2, type: 'choice', points: 1}, {no: 3, type: 'short', points: 2}]},
  {...task, id: '3', title: '연립방정식 적용', due_at: '2026-12-26T13:00:00Z', submitted_at: '2026-12-26T11:20:00Z', graded: true, kind: 'choice',
    instructions: '', problems: [1, 2], items: [{no: 1, type: 'choice', points: 1}, {no: 2, type: 'choice', points: 1}], answers: {1: '3', 2: '5'}, revision: 3},
];

/** 검수용 가짜 결과. */
export function sampleResults(area: Area): ResultTask[] {
  const child = area === 'parent' ? '테스트학생1' : null;
  return [
    {id: '3', title: '연립방정식 적용', subject: 'math', submitted_at: '2026-12-26T11:20:00Z', graded_at: '2026-12-26T11:20:00Z', child,
      count: 2, correct: 1, earned: 1, total: 2, commented: true, problems: [1, 2], wrong: [2],
      items: [{no: 1, type: 'choice', points: 1}, {no: 2, type: 'choice', points: 1}], answers: {1: '3', 2: '5'}, feedback: '식은 잘 세웠어요.\n2번은 부호를 다시 확인해 보세요.'},
    {id: '4', title: '도형의 닮음 풀이', subject: 'math', submitted_at: '2026-12-24T10:00:00Z', graded_at: '2026-12-25T02:00:00Z', child,
      count: 3, correct: 3, earned: null, total: null, commented: false, problems: [1, 2, 3], wrong: [], items: [], answers: {}, feedback: ''},
  ];
}

/** 검수용 가짜 제출 현황. 채점된 숙제의 id는 가짜 결과와 같다. */
const row = {subject: 'math', submitted_at: null, graded: false, earned: null, total: null, commented: false} as const;
export const sampleStatus: ChildStatus[] = [
  {id: '1', name: '테스트학생1', homework: [
    {...row, id: '1', title: '일차함수 풀이', due_at: '2099-01-05T13:00:00Z', count: 3, correct: 3},
    {...row, id: '5', title: '단어 시험 준비', subject: 'english', due_at: '2026-12-27T13:00:00Z', count: 2, correct: 2},
    {...row, id: '6', title: '확률 연습', due_at: '2026-12-27T13:00:00Z', submitted_at: '2026-12-27T14:10:00Z', count: 4, correct: 4},
    {...row, id: '3', title: '연립방정식 적용', due_at: '2026-12-26T13:00:00Z', submitted_at: '2026-12-26T11:20:00Z', graded: true,
      count: 2, correct: 1, earned: 1, total: 2, commented: true},
    {...row, id: '4', title: '도형의 닮음 풀이', due_at: '2026-12-24T13:00:00Z', submitted_at: '2026-12-24T10:00:00Z', graded: true, count: 3, correct: 3},
  ]},
  {id: '2', name: '테스트학생2', homework: []},
];

/** 검수용 가짜 리포트. */
export const sampleReports: ChildReports[] = [
  {id: '1', name: '테스트학생1', reports: [
    {id: '1', period: 'week', period_start: '2026-12-21', period_end: '2026-12-27', note: '식을 세우는 힘이 좋아졌어요. 부호 실수만 줄이면 됩니다.',
      subjects: {
        english: {assigned: 1, submitted: 0, late: 0, graded: 0, questions: 0, correct: 0, earned: null, total: null},
        math: {assigned: 3, submitted: 3, late: 1, graded: 2, questions: 5, correct: 4, earned: 1, total: 2},
      },
      comments: [{id: '3', title: '연립방정식 적용', subject: 'math'}]},
    {id: '2', period: 'week', period_start: '2026-12-14', period_end: '2026-12-20', note: '', subjects: {}, comments: []},
  ]},
  {id: '2', name: '테스트학생2', reports: []},
];
