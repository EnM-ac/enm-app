import type {HomeworkItem, Question} from './homework';

export type ResultItem = {
  id: string; title: string; subject: HomeworkItem['subject']; submitted_at: string; graded_at: string;
  /** 자녀 이름(실명). 학부모 화면에서만 채워진다. */
  child: string | null;
  count: number; correct: number;
  /** 배점이 있는 답 입력형만 점수가 있다. 사진 숙제는 맞은 문제 수만 보여 준다. */
  earned: number | null; total: number | null;
  commented: boolean;
};
export type ResultTask = ResultItem & {
  problems: number[]; wrong: number[]; items: Question[]; answers: Record<string, string>; feedback: string;
};
export type Line = {no: number; right: boolean; points?: number; answer?: string};

export function scoreOf({earned, total, correct, count}: Pick<ResultItem, 'earned' | 'total' | 'correct' | 'count'>): string {
  return earned === null || total === null ? `${count}문제 중 ${correct}문제 정답` : `${total}점 중 ${earned}점`;
}

/** 정답은 서버가 보내지 않는다. 답 입력형만 낸 답을 함께 보여 준다. */
export function linesOf({problems, wrong, items, answers}: ResultTask): Line[] {
  const points = new Map(items.map(item => [item.no, item.points]));
  return problems.map(no => ({
    no, right: !wrong.includes(no), points: points.get(no), answer: points.has(no) ? answers[no] || '비워 둠' : undefined,
  }));
}
