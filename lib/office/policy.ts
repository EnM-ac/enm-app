import {allowedSubjects, isAdmin, type Staff} from './model';
const actions:Record<string,string[]> = {
  office_core:['session.bulk','session.save','session.attendance','session.makeup','learning.journal.save',
    'learning.makeup.save','material.create','material.revise','material.submit','material.review',
    'money.post','money.reverse','billing.invoice.save','billing.payment.link','billing.payment.unlink',
    'cs.ticket.save','cs.note.add','followup.save','settings.publish','staff.save'],
  office_homework:['assign'],
  office_grading:['compare','grade'],
  office_reports:['note'],
  office_notices:['publish'],
  office_students:['register','invite','unlink','reissue'],
  office_student_delete:['student.delete'],
};
export function rpcFor(action:string) {
  return Object.entries(actions).find(([,actions])=>actions.includes(action))?.[0];
}
export const adminMenus = ['staff','payments','cs','settings'];
export function canVisit(staff:Staff, tab:string, subject?:string|null) {
  const permitted=allowedSubjects(staff);
  return permitted.length>0 && (!subject || permitted.some(s=>s===subject))
    && (!adminMenus.includes(tab) || isAdmin(staff));
}

// 학생·학부모 로그인이 남아 있으면 옮기지 않고 선생님 로그인 칸을 보여 준다. /나 /office로 보내면 다시 여기로 돌아온다.
export function officeLoginDestination(role: import('../access').Role) {
  return ['owner', 'ops', 'teacher', 'english_lead'].includes(role) ? '/office' : null;
}
