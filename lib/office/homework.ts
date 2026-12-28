export const kinds = {photo: '풀이 사진', choice: '객관식', short: '단답형', mixed: '객관식·단답 혼합', legacy: '기존 숙제'};
export type Kind = Exclude<keyof typeof kinds, 'legacy'>;
export type ItemType = 'choice' | 'short';
export type ItemSettings = Record<number, {type?: ItemType; points?: string}>;

export interface Assignment {
  id: string;
  enrollment_id: string;
  title: string;
  instructions: string;
  due_at: string;
  problems: number[];
  items?: {no: number; type: ItemType; points: number}[];
  kind: keyof typeof kinds;
  created_at: string;
  submitted_at: string | null;
  solution: string;
  answers: Record<string, string>;
  photo_count: number;
  graded_at: string | null;
  wrong: number[];
  feedback: string;
  revision: number;
}

export function assignmentStatus(task: Assignment) {
  return task.graded_at ? '채점 완료' : task.submitted_at ? '채점 대기' : '미제출';
}

export function kst(iso: string) {
  return new Date(Date.parse(iso) + 9 * 3600_000).toISOString().slice(0, 16);
}

export function parseDue(raw: string, now: number) {
  const value = Date.parse(raw + ':00+09:00');
  if (!Number.isFinite(value) || kst(new Date(value).toISOString()) !== raw || value <= now) {
    throw new Error('마감은 현재 시각 이후의 한국 시간으로 정해 주세요.');
  }
  return new Date(value).toISOString();
}

// F1 정답지 계약. 학생이 입력한 answers와 분리하고 출제 요청에만 포함한다.
export function answerKey(kind: Kind, numbers: number[], values: Record<number, string>, settings: ItemSettings = {}) {
  if (kind === 'photo') return null;
  const items = numbers.map(no => {
    const type = kind === 'mixed' ? settings[no]?.type ?? 'choice' : kind;
    const points = Number(settings[no]?.points ?? '1');
    if (!Number.isInteger(points) || points < 1 || points > 100) {
      throw new Error(`${no}번 배점은 1~100 사이의 정수로 입력해 주세요.`);
    }
    const value = values[no]?.trim() ?? '';
    if (type === 'choice') {
      if (!/^[1-9]$/.test(value)) throw new Error(`${no}번의 정답을 1~9 중 하나로 선택해 주세요.`);
      return {no, type, answer: value, points};
    }
    const answer = value.split('|').map(s => s.trim());
    if (answer.length > 10 || answer.some(s => !s || s.length > 500)) {
      throw new Error(`${no}번 정답을 확인해 주세요. 답은 각각 500자까지, 최대 10개예요.`);
    }
    return {no, type, answer: [...new Set(answer)], points};
  });
  return {version: 1, items};
}

export function parseProblems(value: string): number[] {
  const numbers = new Set<number>();
  const parts = value.trim().replace(/\s*[-~–—～]\s*/g, '-').split(/[,，\s]+/);
  for (const part of parts) {
    const match = /^(\d{1,4})(?:-(\d{1,4}))?$/.exec(part);
    if (!match) throw new Error('1부터 9999까지의 번호를 입력해 주세요. 예) 1-5, 8, 12');
    const start = Number(match[1]);
    const end = Number(match[2] ?? match[1]);
    if (!start || end < start) throw new Error('1 이상의 작은 번호부터 큰 번호 순서로 범위를 적어 주세요.');
    for (let n = start; n <= end; n++) {
      if (numbers.has(n)) throw new Error(`${n}번이 두 번 들어갔어요.`);
      numbers.add(n);
      if (numbers.size > 100) throw new Error('숙제 한 건에 최대 100문제까지 등록할 수 있어요.');
    }
  }
  return [...numbers].sort((a,b) => a - b);
}

export function problemRanges(numbers: readonly number[]): string {
  const ranges: string[] = [];
  for (let i = 0; i < numbers.length; i++) {
    const first = numbers[i];
    while (numbers[i + 1] === numbers[i] + 1) i++;
    ranges.push(first === numbers[i] ? String(first) : `${first}–${numbers[i]}`);
  }
  return ranges.join(', ');
}

// Keep integer counts as the source of truth. Empty samples have no percentage.
function rate(n: number, total: number) {
  return total ? Math.round(1000 * n / total) / 10 : null;
}

export function homeworkStats(assignments: readonly Assignment[], now: number) {
  let submitted = 0, late = 0, missing = 0, upcoming = 0;
  let graded = 0, correct = 0, problems = 0;
  for (const a of assignments) {
    if (!a.submitted_at) {
      if (Date.parse(a.due_at) <= now) missing++;
      else upcoming++;
      continue;
    }
    submitted++;
    if (Date.parse(a.submitted_at) > Date.parse(a.due_at)) late++;
    if (!a.graded_at) continue;
    graded++;
    problems += a.problems.length;
    correct += a.problems.length - a.wrong.length;
  }
  const eligible = submitted + missing;
  return {
    submitted, late, missing, upcoming, eligible, graded, problems, correct,
    submissionRate: rate(submitted, eligible), accuracy: rate(correct, problems),
  };
}

// Only storage objects belonging to this submission may be opened by the photo route.
export function isSubmittedPhoto(path: unknown, assignment: string): path is string {
  if (typeof path !== 'string') return false;
  const parts = path.split('/');
  const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
  return parts.length === 3 && uuid.test(parts[0]) && parts[1] === assignment && uuid.test(assignment)
    && uuid.test(parts[2].split('.')[0]) && /^[^.]+\.(jpg|jpeg|png|webp)$/.test(parts[2]);
}
