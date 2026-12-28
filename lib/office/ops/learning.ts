import type { AppData, Session } from './types';

export interface LessonJournal {
  id:string; session_id:string; progress:string; homework:string; assessment:string; next_plan:string;
  revision:number; created_by:string; updated_by:string; created_at:string; updated_at:string;
}
export type MakeupStatus='required'|'discussing'|'not_required'|'resolved';
export interface MakeupFollowup {
  id:string; session_id:string; status:MakeupStatus; due_on:string|null; note:string;
  revision:number; created_by:string; updated_by:string; created_at:string; updated_at:string;
}
export type LearningData=AppData & { lesson_journals:LessonJournal[]; makeup_followups:MakeupFollowup[] };

/** Derive actual progress from linked sessions, not just a manually edited label. */
export function makeupActual(session:Session,sessions:Session[]):'scheduled'|'completed'|null {
  const linked=sessions.filter(x=>x.makeup_of_id===session.id);
  if(linked.some(x=>x.status==='completed'))return 'completed';
  if(linked.some(x=>x.status==='scheduled'))return 'scheduled';
  return null;
}
export function pendingMakeupCount(data:LearningData):number {
  return data.sessions.filter(s=>!s.makeup_of_id && ['absent','cancelled'].includes(s.status) && !makeupActual(s,data.sessions))
    .filter(s=>{const f=data.makeup_followups.find(x=>x.session_id===s.id);return !f || ['required','discussing'].includes(f.status);}).length;
}
