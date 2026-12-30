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
export const onDay = (value: string) => day.format(new Date(value));
export const when = (value: string) => `${onDay(value)} ${clock.format(new Date(value))}`;

/** 채점이 끝나면 결과가 우선이고, 늦은 제출도 제출됨으로 본다. */
export function stateOf(item: Pick<HomeworkItem, 'graded' | 'submitted_at' | 'due_at'>, now = Date.now()): {label: string; tone: 'todo' | 'late' | 'done'} {
  if (item.graded) return {label: '채점 완료', tone: 'done'};
  if (item.submitted_at) return {label: '제출됨', tone: 'done'};
  return Date.parse(item.due_at) < now ? {label: '미제출 · 기한 지남', tone: 'late'} : {label: '미제출', tone: 'todo'};
}

export type Due = 'soon' | 'late';
export type DueItem = Pick<HomeworkItem, 'due_at' | 'submitted_at' | 'graded'> & {open?: boolean};
const minute = 60_000, hour = 60 * minute, day24 = 24 * hour;

/** 미제출 숙제의 기한 상태. 정확히 24시간 전과 기한 정각은 임박이다. open이 없으면(학부모 제출 현황) 열린 숙제로 본다. */
export function dueOf(item: DueItem, now: number): Due | null {
  if (item.graded || item.submitted_at || item.open === false) return null;
  const left = Date.parse(item.due_at) - now;
  return left < 0 ? 'late' : left <= day24 ? 'soon' : null;
}

/** 서울 날짜를 1970-01-01부터 센 일수. 한국은 서머타임이 없어 9시간만 더한다. */
export const seoulDay = (ms: number) => Math.floor((ms + 9 * hour) / day24);

/** 임박하거나 지난 숙제의 글자. 남은 시간은 내림하고 지난 날은 서울 날짜로 센다. */
export function dueText(due_at: string, now: number) {
  const due = Date.parse(due_at), left = due - now;
  if (left >= hour) return `${Math.floor(left / hour)}시간 남음`;
  if (left >= 0) return left >= minute ? `${Math.floor(left / minute)}분 남음` : '1분 미만 남음';
  const days = seoulDay(now) - seoulDay(due);
  return days === 0 ? '기한 지남' : days === 1 ? '하루 지남' : `${days}일 지남`;
}

/** 답 입력형이 아니면 풀이 사진을 받는다. 유형이 없는 기존 숙제도 사진으로 낸다. */
export const takesAnswers = (kind: HomeworkItem['kind']) => kind === 'choice' || kind === 'short' || kind === 'mixed';

const longEdge = 1600;

/** 긴 변을 1600px 이하로 줄인 크기. 작은 사진은 키우지 않는다. */
export function fit(width: number, height: number) {
  const scale = Math.min(1, longEdge / Math.max(width, height));
  return {width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale))};
}
