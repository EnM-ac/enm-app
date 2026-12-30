import {seoulDay, type HomeworkTask} from './homework';
import type {NoticeItem} from './notices';
import type {ChildReports} from './reports';
import type {ResultTask} from './results';
import type {ChildStatus} from './status';
import type {Area} from './access';
import {weekOf} from './schedule';
import {isYoung, stageOf, type Stage} from './stage';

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

/** 견본 상태: 평소, 임박만, 지남만, 둘 다. 주소의 ?due=로 고른다. */
export type SampleDue = 'calm' | 'soon' | 'late' | 'both';
export const sampleDue = (value: unknown): SampleDue => value === 'soon' || value === 'late' || value === 'both' ? value : 'calm';

const hour = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
/** 서울 날짜(일수)의 시각. clock은 24시간제 숫자다. */
const at = (day: number, clock: number) => iso(day * 24 * hour + (clock - 9) * hour);

/** 견본 숙제의 기한과 제출 시각. 언제 열어도 같은 상태가 보이도록 지금 시각에서 만든다. */
function sampleTimes(now: number) {
  const today = seoulDay(now), [monday, , , , , , sunday] = weekOf(now);
  return {
    calm: iso(Math.max(Date.parse(at(sunday, 22)), now + 25 * hour)), later: iso(now + 96 * hour), soon: iso(now + 10 * hour - 60_000),
    yesterday: at(today - 1, 22), lastFriday: at(monday - 3, 22),
    handed: {due_at: iso(now + 72 * hour), submitted_at: iso(Math.max(now - 2 * hour, Date.parse(at(monday, 0))))},
    tardy: {due_at: at(today - 2, 22), submitted_at: at(today - 1, 10)},
    graded: {due_at: at(today - 3, 22), submitted_at: at(today - 3, 20)},
    older: {due_at: at(today - 5, 22), submitted_at: at(today - 5, 19)},
    past: [4, 5, 6].map(days => ({due_at: at(monday - days, 22), submitted_at: at(monday - days, 18)})),
    closed: at(today - 6, 22), checked: at(today - 4, 11),
  };
}

const task: HomeworkTask = {
  id: '1', title: '일차함수 풀이', subject: 'math', due_at: '', submitted_at: null, graded: false, kind: 'photo', open: true,
  instructions: '풀이 과정이 모두 보이게 찍어 주세요.', problems: [1, 2, 3], items: [], answers: {}, photos: [], revision: 1,
};

/** 검수용 가짜 숙제. 제출 버튼은 꺼져 있다. 10번은 수강이 끝나 낼 수 없는 숙제다. */
export function sampleHomework(now: number, due: SampleDue): HomeworkTask[] {
  const t = sampleTimes(now), late = due === 'late' || due === 'both', soon = due === 'soon' || due === 'both';
  return [
    {...task, id: '10', title: '지수 계산', due_at: t.closed, open: false},
    ...late ? [
      {...task, id: '8', title: '본문 해석 3과', subject: 'english' as const, due_at: t.lastFriday},
      {...task, id: '5', title: '단어 시험 준비', subject: 'english' as const, due_at: t.yesterday},
    ] : [],
    ...soon ? [{...task, id: '7', title: '함수 단원 정리', due_at: t.soon}] : [],
    {...task, due_at: t.calm},
    {...task, id: '2', title: '관계대명사 복습', subject: 'english', due_at: t.later, kind: 'mixed', instructions: '3번은 단어 하나로 답해 주세요.',
      items: [{no: 1, type: 'choice', points: 1}, {no: 2, type: 'choice', points: 1}, {no: 3, type: 'short', points: 2}]},
    {...task, id: '6', title: '확률 연습', ...t.tardy},
    {...task, id: '9', title: '어법 20제', subject: 'english', ...t.handed},
    {...task, id: '3', title: '연립방정식 적용', ...t.graded, graded: true, kind: 'choice',
      instructions: '', problems: [1, 2], items: [{no: 1, type: 'choice', points: 1}, {no: 2, type: 'choice', points: 1}], answers: {1: '3', 2: '5'}, revision: 3},
    ...['확률 기본', '단어 20개', '도형의 넓이'].map((title, i) => ({...task, id: String(11 + i), title, ...t.past[i]})),
  ];
}

const titles: Partial<Record<Stage, Record<string, string>>> = {
  lower: {1: '덧셈 놀이', 2: '알파벳 쓰기', 3: '모양 찾기', 5: '단어 따라 쓰기', 6: '시계 보기', 7: '뺄셈 놀이', 8: '파닉스 읽기', 9: '색깔 단어', 10: '구구단 2단'},
  upper: {1: '분수의 덧셈', 2: '현재진행형 연습', 3: '약수와 배수', 5: '단어 20개', 6: '소수의 곱셈', 7: '평균 구하기', 8: '짧은 글 읽기', 9: '문장 순서 맞추기', 10: '비와 비율'},
  high: {1: '수열의 합', 2: '모의고사 빈칸 추론', 3: '지수와 로그', 5: '단어 시험 준비', 6: '삼각함수 그래프', 7: '미분 단원 정리', 8: '장문 독해', 9: '어법 20제', 10: '확률과 통계'},
};
/** 학년에 어울리는 제목을 단 견본. 초등의 답 입력 숙제는 문제 번호가 1부터 이어지지 않는다. */
export const sampleStage = (items: HomeworkTask[], stage: Stage): HomeworkTask[] => items.map(item => ({...item, title: titles[stage]?.[item.id] ?? item.title,
  ...isYoung(stage) && item.id === '7' && {kind: 'choice' as const, problems: [1, 2], instructions: '',
    items: [{no: 1, type: 'choice' as const, points: 1}, {no: 2, type: 'choice' as const, points: 1}]},
  ...isYoung(stage) && item.id === '2' && {problems: [4, 5, 7], instructions: '7번은 단어 하나로 답해 주세요.',
    items: item.items.map((question, i) => ({...question, no: [4, 5, 7][i]}))}}));

type Query = Record<string, string | string[] | undefined>;
/** 견본 주소: ?due=는 숙제 상태, ?grade=는 학년 글자(예: 초3), ?left=0은 다 낸 화면이다. query는 화면을 옮겨도 이 값을 이어 준다. */
export function sampleView({due: chosen, grade, left}: Query) {
  const due = sampleDue(chosen), query = new URLSearchParams();
  if (due !== 'calm') query.set('due', due);
  if (typeof grade === 'string') query.set('grade', grade);
  if (left === '0') query.set('left', '0');
  const stage = stageOf(grade);
  return {due, stage, query: query.toString(),
    homework: (now: number) => sampleStage(sampleHomework(now, due), stage).filter(item => left !== '0' || item.submitted_at)};
}

/** 검수용 가짜 결과. */
export function sampleResults(area: Area, now: number): ResultTask[] {
  const child = area === 'parent' ? '테스트학생1' : null, t = sampleTimes(now);
  return [
    {id: '3', title: '연립방정식 적용', subject: 'math', submitted_at: t.graded.submitted_at, graded_at: t.graded.submitted_at, child,
      count: 2, correct: 1, earned: 1, total: 2, commented: true, problems: [1, 2], wrong: [2],
      items: [{no: 1, type: 'choice', points: 1}, {no: 2, type: 'choice', points: 1}], answers: {1: '3', 2: '5'}, feedback: '식은 잘 세웠어요.\n2번은 부호를 다시 확인해 보세요.'},
    {id: '4', title: '도형의 닮음 풀이', subject: 'math', submitted_at: t.older.submitted_at, graded_at: t.checked, child,
      count: 3, correct: 3, earned: null, total: null, commented: false, problems: [1, 2, 3], wrong: [], items: [], answers: {}, feedback: ''},
  ];
}

const row = {subject: 'math', submitted_at: null, graded: false, earned: null, total: null, commented: false} as const;

/** 검수용 가짜 제출 현황. 채점된 숙제의 id는 가짜 결과와 같다. */
export function sampleStatus(now: number, due: SampleDue): ChildStatus[] {
  const t = sampleTimes(now), late = due === 'late' || due === 'both', soon = due === 'soon' || due === 'both';
  return [
    {id: '1', name: '테스트학생1', homework: [
      {...row, id: '2', title: '관계대명사 복습', subject: 'english', due_at: t.later, count: 3, correct: 3},
      {...row, id: '1', title: '일차함수 풀이', due_at: t.calm, count: 3, correct: 3},
      ...soon ? [{...row, id: '7', title: '함수 단원 정리', due_at: t.soon, count: 3, correct: 3}] : [],
      ...late ? [
        {...row, id: '5', title: '단어 시험 준비', subject: 'english' as const, due_at: t.yesterday, count: 2, correct: 2},
        {...row, id: '8', title: '본문 해석 3과', subject: 'english' as const, due_at: t.lastFriday, count: 2, correct: 2},
      ] : [],
      {...row, id: '9', title: '어법 20제', subject: 'english', ...t.handed, count: 20, correct: 20},
      {...row, id: '6', title: '확률 연습', ...t.tardy, count: 4, correct: 4},
      {...row, id: '3', title: '연립방정식 적용', ...t.graded, graded: true, count: 2, correct: 1, earned: 1, total: 2, commented: true},
      {...row, id: '4', title: '도형의 닮음 풀이', ...t.older, graded: true, count: 3, correct: 3},
    ]},
    {id: '2', name: '테스트학생2', homework: []},
  ];
}

/** 검수용 가짜 리포트. 3번 자녀는 점수가 없고 4번 자녀는 숙제가 없던 리포트다. */
export const sampleReports: ChildReports[] = [
  {id: '1', name: '테스트학생1', reports: [
    {id: '1', period: 'week', period_start: '2026-12-21', period_end: '2026-12-27', note: '식을 세우는 힘이 좋아졌어요. 부호 실수만 줄이면 됩니다.',
      subjects: {
        english: {assigned: 1, submitted: 0, late: 0, graded: 0, questions: 0, correct: 0, earned: null, total: null},
        math: {assigned: 3, submitted: 3, late: 1, graded: 2, questions: 5, correct: 4, earned: 1, total: 2},
      },
      comments: [{id: '3', title: '연립방정식 적용', subject: 'math'}]},
    {id: '2', period: 'week', period_start: '2026-12-14', period_end: '2026-12-20', note: '이번 주에는 단원 정리를 했어요.',
      subjects: {math: {assigned: 2, submitted: 2, late: 0, graded: 2, questions: 8, correct: 6, earned: 6, total: 8}}, comments: []},
  ]},
  {id: '2', name: '테스트학생2', reports: []},
  {id: '3', name: '테스트학생3', reports: [
    {id: '3', period: 'month', period_start: '2026-12-01', period_end: '2026-12-31', note: '', comments: [],
      subjects: {
        english: {assigned: 2, submitted: 2, late: 0, graded: 0, questions: 0, correct: 0, earned: null, total: null},
        math: {assigned: 3, submitted: 3, late: 0, graded: 3, questions: 12, correct: 9, earned: null, total: null},
      }},
  ]},
  {id: '4', name: '테스트학생4', reports: [
    {id: '4', period: 'week', period_start: '2026-12-21', period_end: '2026-12-27', note: '', subjects: {}, comments: []},
  ]},
];

const count = {assigned: 2, submitted: 2, late: 0, graded: 2, questions: 10, correct: 8, earned: null, total: null};
const weekly = (id: string, period_start: string, period_end: string, more: Partial<ChildReports['reports'][number]> = {}) =>
  ({id, period: 'week' as const, period_start, period_end, note: '', subjects: {math: count}, comments: [], ...more});
/** 초등 자녀의 가짜 리포트: 모두 낸 주(문제가 없던 주가 하나 끼어 있음), 일부만 낸 첫 리포트, 월간이 가장 최근, 숙제가 없던 주. */
export const sampleYoungReports: ChildReports[] = [
  {id: '5', name: '테스트학생5', reports: [
    weekly('15', '2026-12-21', '2026-12-27', {note: '받아올림을 스스로 해냈어요. 읽기는 소리 내어 한 번 더 해 주세요.', comments: [{id: '3', title: '모양 찾기', subject: 'math'}],
      subjects: {math: {...count, questions: 15, correct: 14, earned: 14, total: 15}, english: {...count, late: 1, questions: 10, correct: 9, graded: 1}}}),
    weekly('14', '2026-12-14', '2026-12-20'),
    weekly('13', '2026-12-07', '2026-12-13', {subjects: {math: {...count, graded: 0, questions: 0, correct: 0}}}),
    weekly('12', '2026-11-30', '2026-12-06', {subjects: {math: {...count, correct: 7}}}),
    weekly('11', '2026-11-23', '2026-11-29', {subjects: {math: {...count, correct: 6}}}),
    weekly('10', '2026-11-16', '2026-11-22', {subjects: {math: {...count, correct: 1}}}),
  ]},
  {id: '6', name: '테스트학생6', reports: [
    weekly('20', '2026-12-21', '2026-12-27', {subjects: {math: {...count, submitted: 1, graded: 0, questions: 0, correct: 0}, english: {...count, questions: 6, correct: 0}}}),
  ]},
  {id: '7', name: '테스트학생7', reports: [
    {...weekly('32', '2027-01-01', '2027-01-31'), period: 'month', subjects: {math: {...count, assigned: 8, submitted: 8, graded: 8, questions: 40, correct: 33}}},
    weekly('31', '2027-01-25', '2027-01-31'), weekly('30', '2027-01-18', '2027-01-24', {subjects: {math: {...count, correct: 0}}}),
  ]},
  {id: '8', name: '테스트학생8', reports: [weekly('40', '2026-12-21', '2026-12-27', {subjects: {}})]},
];
