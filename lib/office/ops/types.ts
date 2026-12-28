import type { LessonJournal, MakeupFollowup } from './learning';
import type { BillingInvoice, BillingPaymentLink } from './billing';
export type Subject = 'math' | 'english';
export type StaffRole = 'owner' | 'english_lead' | 'ops' | 'teacher';
export type StudentStatus = 'active' | 'paused' | 'ended';
export interface Staff { id:string; name:string; email:string|null; role:StaffRole; subjects:Subject[]; approval_subject:Subject|null; active:boolean; created_at?:string; updated_at?:string }
export interface Student { id:string; name:string; grade:string; guardian_name:string; guardian_phone:string; mode:'offline'|'online'|'hybrid'; status:StudentStatus; notes:string; revision:number; created_at:string; updated_at:string; created_by:string }
export interface Enrollment { id:string; student_id:string; subject:Subject; teacher_id:string; status:StudentStatus; started_on:string; price_krw:number|null; billing_unit:'session'|'month'|'package'|'undecided'; settings_snapshot:Record<string,unknown>; revision:number; created_at:string; created_by:string }
export interface Session { id:string; enrollment_id:string; student_id:string; teacher_id:string; subject:Subject; starts_at:string; ends_at:string; status:'scheduled'|'completed'|'cancelled'|'absent'; credit_id:string; makeup_of_id:string|null; consumes_credit:boolean; settings_snapshot:Record<string,unknown>; attendance_note:string; mode:'offline'|'online'; location:string; revision:number; created_at:string; created_by:string }
export interface LessonCredit { id:string; enrollment_id:string; consumed_by_id:string|null; created_at:string }
export interface Material { id:string; title:string; subject:Subject; created_by:string; revision:number; created_at:string; updated_at:string }
export interface MaterialVersion { id:string; material_id:string; version:number; status:'draft'|'pending'|'approved'|'changes_requested'; body:string; file_path:string; review_note:string; reviewed_by:string|null; reviewed_at:string|null; created_by:string; created_at:string }
export interface MoneyEntry { id:string; student_id:string; enrollment_id:string|null; kind:'charge'|'payment'|'refund'|'reversal'; amount_krw:number; occurred_on:string; method:string; note:string; reverses_id:string|null; refund_of_id?:string|null; created_by:string; created_at:string }
export interface SettingsValues { team_name?:string; timezone?:string; default_session_minutes?:number; default_package_sessions?:number|null; lesson_buffer_minutes?:number; makeup_policy?:string; attendance_policy?:string; payment_policy?:string; refund_policy?:string; settlement_policy?:string; prices?:Record<Subject,number|null>; [key:string]:unknown }
export interface SettingsVersion { id:string; revision:number; values:SettingsValues; created_by:string|null; created_at:string }
export interface AuditEntry { id:string; action:string; created_by:string; entity_id:string|null; created_at:string; [key:string]:unknown }
export type CsStatus = 'new'|'in_progress'|'waiting'|'resolved';
export type CsChannel = 'phone'|'text'|'kakao'|'in_person'|'other';
export interface CsTicket { id:string; student_id:string|null; contact_name:string; contact_phone:string; subject:string; channel:CsChannel; status:CsStatus; assignee_id:string|null; summary:string; revision:number; created_by:string; created_at:string; updated_at:string; recruitment_stage:'inquiry'|'consultation_scheduled'|'consulted'|'decision_pending'|'enrolled'|'closed'|null; follow_up_on:string|null }
export interface CsNote { id:string; ticket_id:string; kind:'internal_note'|'response'; body:string; created_by:string; created_at:string }
export interface AppData { currentStaff:Staff; staff:Staff[]; students:Student[]; enrollments:Enrollment[]; sessions:Session[]; lesson_credits:LessonCredit[]; lesson_journals:LessonJournal[]; makeup_followups:MakeupFollowup[]; materials:Material[]; material_versions:MaterialVersion[]; money_entries:MoneyEntry[]; billing_invoices:BillingInvoice[]; billing_payment_links:BillingPaymentLink[]; settings_versions:SettingsVersion[]; cs_tickets:CsTicket[]; cs_notes:CsNote[]; audit_log?:AuditEntry[] }
