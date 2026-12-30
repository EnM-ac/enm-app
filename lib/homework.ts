export type Question = {no: number; type: 'choice' | 'short'; points: number};
export type HomeworkItem = {
  id: string; title: string; subject: 'english' | 'math'; due_at: string; submitted_at: string | null; graded: boolean;
  kind: 'photo' | 'choice' | 'short' | 'mixed' | 'legacy'; open: boolean;
};
export type HomeworkTask = HomeworkItem & {
  instructions: string; problems: number[]; items: Question[]; answers: Record<string, string>; photos: string[]; revision: number;
};

export const subjects = {english: '영어', math: '수학'};

const zone = {timeZone: 'Asia/Seoul'};
const day = new Intl.DateTimeFormat('ko-KR', {month: 'long', day: 'numeric', weekday: 'short', ...zone});
const clock = new Intl.DateTimeFormat('ko-KR', {hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...zone});
export const when = (value: string) => `${day.format(new Date(value))} ${clock.format(new Date(value))}`;

/** 채점이 끝나면 결과가 우선이고, 늦은 제출도 제출됨으로 본다. */
export function stateOf(item: Pick<HomeworkItem, 'graded' | 'submitted_at' | 'due_at'>, now = Date.now()): {label: string; tone: 'todo' | 'late' | 'done'} {
  if (item.graded) return {label: '채점 완료', tone: 'done'};
  if (item.submitted_at) return {label: '제출됨', tone: 'done'};
  return Date.parse(item.due_at) < now ? {label: '미제출 · 기한 지남', tone: 'late'} : {label: '미제출', tone: 'todo'};
}

/** 답 입력형이 아니면 풀이 사진을 받는다. 유형이 없는 기존 숙제도 사진으로 낸다. */
export const takesAnswers = (kind: HomeworkItem['kind']) => kind === 'choice' || kind === 'short' || kind === 'mixed';

const longEdge = 1600;

/** 긴 변을 1600px 이하로 줄인 크기. 작은 사진은 키우지 않는다. */
export function fit(width: number, height: number) {
  const scale = Math.min(1, longEdge / Math.max(width, height));
  return {width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale))};
}
