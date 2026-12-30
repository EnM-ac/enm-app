import {subjects, type HomeworkItem} from './homework';

type Subject = HomeworkItem['subject'];
/** 발행할 때 저장한 값. 배점이 있는 채점 결과가 없으면 earned와 total은 null이다. */
export type Numbers = {
  assigned: number; submitted: number; late: number; graded: number;
  questions: number; correct: number; earned: number | null; total: number | null;
};
export type Report = {
  id: string; period: 'week' | 'month'; period_start: string; period_end: string; note: string;
  subjects: Partial<Record<Subject, Numbers>>;
  comments: {id: string; title: string; subject: Subject}[];
};
export type ChildReports = {id: string; name: string; reports: Report[]};

/** 날짜만 있는 값이라 시간대 변환 없이 읽는다. */
const day = (value: string) => {
  const [, month, date] = value.split('-').map(Number);
  return `${month}월 ${date}일`;
};
export const titleOf = ({period, period_end}: Report) => period === 'week' ? '주간 리포트' : `${Number(period_end.split('-')[1])}월 월간 리포트`;
export const rangeOf = ({period_start, period_end}: Report) => `${day(period_start)} ~ ${day(period_end)}`;

/** 과목별로 보여 줄 문장. 숙제가 없던 과목은 나오지 않는다. */
export function linesOf(report: Report): {subject: string; rate: string; details: string[]}[] {
  return (Object.keys(subjects) as Subject[]).flatMap(subject => {
    const n = report.subjects[subject];
    if (!n?.assigned) return [];
    const waiting = n.submitted - n.graded;
    return [{
      subject: subjects[subject],
      rate: `제출률 ${Math.round(n.submitted / n.assigned * 100)}%`,
      details: [
        `숙제 ${n.assigned}개 중 ${n.submitted}개 제출${n.late ? ` (기한 뒤 제출 ${n.late}개)` : ''}`,
        ...(n.questions ? [`${n.questions}문제 중 ${n.correct}문제 정답`] : []),
        ...(n.earned !== null && n.total ? [`답 입력 숙제 ${n.total}점 중 ${n.earned}점`] : []),
        ...(waiting > 0 ? [`채점 기다리는 숙제 ${waiting}개`] : []),
      ],
    }];
  });
}

/** 가장 최근 리포트를 크게 보여 줄 숫자. 숙제가 없던 기간이면 null이다. */
export function summaryOf(report: Report) {
  const all = (Object.keys(subjects) as Subject[]).flatMap(subject => {
    const n = report.subjects[subject];
    return n?.assigned ? [{subject, ...n}] : [];
  });
  if (!all.length) return null;
  const sum = (key: 'assigned' | 'submitted' | 'late' | 'graded' | 'questions' | 'correct') => all.reduce((total, n) => total + n[key], 0);
  const assigned = sum('assigned'), submitted = sum('submitted');
  return {
    assigned, submitted, missing: assigned - submitted, late: sum('late'), waiting: submitted - sum('graded'),
    questions: sum('questions'), correct: sum('correct'), rate: Math.round(submitted / assigned * 100),
    subjects: all.map(({subject, assigned: n, submitted: handed, earned, total, questions, correct}) => {
      const points = earned !== null && !!total;
      return {subject, assigned: n, submitted: handed, points, score: points ? `${earned}/${total}점` : questions ? `${correct}/${questions}문제` : '채점된 숙제 없음'};
    }),
  };
}

/** 초등 리포트의 한 문장. 주간 리포트는 다음 주에도 보이므로 "이번 주"라고 쓰지 않는다. */
export function sentenceOf(sum: ReturnType<typeof summaryOf>) {
  if (!sum) return '숙제가 없었어요';
  return sum.missing ? `숙제 ${sum.assigned}개 중 ${sum.submitted}개를 냈어요` : '숙제를 모두 냈어요';
}

/** 초등 리포트의 막대: 최근 주간 리포트 4개의 맞은 문제 비율을 오래된 순서로. 문제가 없던 주는 건너뛰고, 견줄 주가 없으면 비운다. */
export function weekBars(reports: Report[]) {
  const bars = reports.flatMap(report => {
    const sum = report.period === 'week' ? summaryOf(report) : null;
    return sum?.questions ? [{id: report.id, start: report.period_start, rate: Math.round(sum.correct / sum.questions * 100)}] : [];
  }).slice(0, 4).reverse();
  return bars.length > 1 ? bars : [];
}
