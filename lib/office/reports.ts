import type {Subject} from './ops/types';

type Numbers = Partial<Record<
  'assigned' | 'submitted' | 'late' | 'graded' | 'questions' | 'correct' | 'earned' | 'total', number
>>;

export interface Report {
  id: string;
  student_id: string;
  subject: Subject | null;
  subjects?: Partial<Record<Subject, Numbers>> | null;
  period: 'week' | 'month';
  period_start: string;
  period_end: string;
  teacher_note: string;
  published_at: string | null;
  revision: number;
}

export function reportQueue(reports: Report[], subject: Subject, admin: boolean, pendingOnly: boolean) {
  return reports.filter(r =>
    (r.subject === subject || (admin && r.subject === null)) && (!pendingOnly || !r.teacher_note.trim())
  ).sort((a, b) => b.period_end.localeCompare(a.period_end) || a.period.localeCompare(b.period));
}

// K8이 발행할 때 저장한 수치를 그대로 사용한다. 사진은 정답 문항 수에 포함되고 배점 합계에서만 빠진다.
export function reportSummary(report: Report) {
  return (['english', 'math'] as const).flatMap(subject => {
    if (report.subject !== null && subject !== report.subject) return [];
    const n = report.subjects?.[subject];
    if (!n?.assigned || n.submitted == null || n.graded == null) return [];
    const details: string[] = [];
    if (n.late) details.push(`늦은 제출 ${n.late}건`);
    if (n.questions && n.correct != null) details.push(`정답 ${n.correct}/${n.questions}문항`);
    if (n.total && n.earned != null) details.push(`답 입력 ${n.earned}/${n.total}점`);
    return [{
      subject, label: subject === 'english' ? '영어' : '수학',
      submitted: `제출 ${n.submitted}/${n.assigned}건 (${Math.round(n.submitted / n.assigned * 100)}%)`,
      graded: n.submitted ? `채점 ${n.graded}/${n.submitted}건` : '채점 대상 없음',
      details: details.join(' · '),
    }];
  });
}

export function reportNote(input: string) {
  if (/[\r\n\t\u2028\u2029]/.test(input) || input.trim().length > 500) {
    throw new Error('의견을 한 줄로 500자 이내에 입력해 주세요.');
  }
  return input.trim();
}
