import type {Subject} from './ops/types';

export interface Report {
  id: string;
  student_id: string;
  subject: Subject | null;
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
  ).sort((a, b) => b.period_end.localeCompare(a.period_end));
}

export function reportNote(input: string) {
  if (/[\r\n\t\u2028\u2029]/.test(input) || input.trim().length > 500) {
    throw new Error('의견을 한 줄로 500자 이내에 입력해 주세요.');
  }
  return input.trim();
}
