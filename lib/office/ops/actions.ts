import {assertNoScheduleOverlap, buildWeeklySessions, utcToKstDate, utcToKstDateTime} from './domain';
import {makeupActual} from './learning';
import type {AppData, Session, Student, CsTicket, MoneyEntry} from './types';

export const today = () => utcToKstDate(new Date().toISOString());
export const time = (iso: string) => utcToKstDateTime(iso).replace('T', ' ');
export const won = (amount: number) => amount.toLocaleString('ko-KR') + '원';
export const subjectNames = {math:'수학', english:'영어'};
export function studentLabel(student?: Student & {code?: string | null}) {
  return student?.code || student?.name || '미연결';
}

export function scheduleTimes(
  start: string, end: string, repeat: number, teacher_id: string, student_id: string,
  existing: Session[], id?: string,
) {
  const times = buildWeeklySessions(start, end, repeat);
  if (Date.parse(times[0].ends_at) - Date.parse(times[0].starts_at) > 8 * 3600000) {
    throw new Error('한 수업은 8시간까지 등록할 수 있어요.');
  }
  for (const slot of times) {
    assertNoScheduleOverlap({...slot, teacher_id, student_id, id, status:'scheduled'}, existing);
  }
  return times[0];
}

export function needsMakeup(s: Session, data: Pick<AppData, 'sessions' | 'makeup_followups'>) {
  if (s.makeup_of_id || !['absent', 'cancelled'].includes(s.status) || makeupActual(s, data.sessions)) return false;
  const follow = data.makeup_followups.find(f => f.session_id === s.id);
  return !follow || ['required','discussing'].includes(follow.status);
}

export function dueTicket(t: Pick<CsTicket, 'follow_up_on'>, date: string) {
  return !!t.follow_up_on && t.follow_up_on <= date;
}

export function netPayment(payment: MoneyEntry, entries: MoneyEntry[]) {
  const reversed = new Set(entries.filter(e => e.kind === 'reversal').map(e => e.reverses_id));
  if (payment.kind !== 'payment' || reversed.has(payment.id)) return 0;
  return entries.filter(e => e.kind === 'refund' && e.refund_of_id === payment.id && !reversed.has(e.id))
    .reduce((left, refund) => left - refund.amount_krw, payment.amount_krw);
}

export function eligiblePayments(data: Pick<AppData,'money_entries'|'billing_payment_links'>, charge: MoneyEntry, remaining: number) {
  const linked = new Set(data.billing_payment_links.map(l => l.payment_id));
  return data.money_entries.filter(p => {
    if (p.kind !== 'payment' || linked.has(p.id) || p.student_id !== charge.student_id) return false;
    if (charge.enrollment_id && p.enrollment_id && p.enrollment_id !== charge.enrollment_id) return false;
    const net = netPayment(p, data.money_entries);
    return net > 0 && net <= remaining;
  });
}
