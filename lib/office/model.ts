import type {AppData, Enrollment, Staff, Student, Subject} from './ops/types';
type Assignment={id:string;enrollment_id:string;title:string;submitted_at:string|null;graded_at:string|null};
type Report=never;
type Notice=never;

export type {Subject, Staff};
export const subjects = {english:'영어',math:'수학'} as const;
export const isAdmin = (staff: Staff) => staff.active && (staff.role==='owner'||staff.role==='ops');
export function allowedSubjects(staff:Staff):Subject[] {
  if (!staff.active) return [];
  return (Object.keys(subjects) as Subject[]).filter(s=>isAdmin(staff)||staff.subjects.includes(s));
}
type Profile = {code:string;class_name:string;under_14:boolean|null};
export interface OfficeData extends AppData {
  students:(Student & Profile)[];
  enrollments:(Enrollment & Profile & {name:string;grade:string})[];
  guardians:{id:string; student_id:string; label:string}[];
  assignments:Assignment[];
  reports:Report[];
  notices:Notice[];
}
export interface OfficeProps {
  data:OfficeData;
  subject:Subject;
  admin:boolean;
  preview:boolean;
  busy:boolean;
  run:(action:string,payload:Record<string,unknown>)=>Promise<any>;
  refresh:()=>Promise<void>;
}
