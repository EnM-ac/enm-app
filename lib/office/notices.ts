import type {Enrollment, Student, Subject} from './ops/types';

export interface Notice {
  id: string;
  subject: Subject | null;
  title: string;
  body: string;
  published_at: string;
  count: number;
}
export type Target = 'all' | 'subject' | 'student' | 'class';

type Recipient = Pick<Student,'id'|'name'|'status'> & {class_name: string; code: string};
type Course = Pick<Enrollment,'student_id'|'subject'|'status'>;

export function noticeRecipients(students: Recipient[], enrollments: Course[], subject: Subject | null) {
  const ids = new Set(enrollments.filter(e =>
    e.status === 'active' && (!subject || e.subject === subject)
  ).map(e => e.student_id));
  return students.filter(s => s.status === 'active' && ids.has(s.id));
}

export function publication(target: Target, subject: Subject, selected: string, title: string, body: string) {
  return {
    target, subject: target === 'all' ? null : subject, title: title.trim(), body: body.trim(),
    ...(target === 'student' && {student_id: selected}),
    ...(target === 'class' && {class_name: selected}),
  };
}
