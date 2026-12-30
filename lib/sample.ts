import type {HomeworkTask} from './homework';
import type {NoticeItem} from './notices';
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
