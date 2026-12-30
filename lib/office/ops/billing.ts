import type { AppData, MoneyEntry } from './types';
export interface BillingInvoice { id:string; charge_id:string; period_start:string; period_end:string; due_on:string; revision:number; created_by:string; created_at:string; updated_at:string }
export interface BillingPaymentLink { id:string; invoice_id:string; payment_id:string; created_by:string; created_at:string }
export type BillingData = AppData & { billing_invoices:BillingInvoice[]; billing_payment_links:BillingPaymentLink[] };
export function billingSummary(data: BillingData, invoice: BillingInvoice) {
  const charge = data.money_entries.find(e => e.id === invoice.charge_id);
  const reversals = new Set(data.money_entries.filter(e => e.kind === 'reversal').map(e => e.reverses_id));
  const links = data.billing_payment_links.filter(l => l.invoice_id === invoice.id);
  const payments = links.map(link => ({link, payment:data.money_entries.find(e=>e.id === link.payment_id)})).filter((row):row is {link:BillingPaymentLink;payment:MoneyEntry} => !!row.payment);
  const effective = payments.map(({link,payment}) => {
    const refunded = data.money_entries.filter(e => e.kind === 'refund' && e.refund_of_id === payment.id && !reversals.has(e.id)).reduce((total,e)=>total + e.amount_krw,0);
    return {link,payment,refunded,net:reversals.has(payment.id) ? 0 : payment.amount_krw - refunded,reversed:reversals.has(payment.id)};
  });
  const paid = effective.reduce((sum,row) => sum + row.net,0);
  const reversed = !charge || reversals.has(charge.id);
  return {charge, payments:effective, paid, remaining:reversed ? 0 : Math.max(0,(charge?.amount_krw || 0)-paid), excess:reversed ? 0 : Math.max(0,paid-(charge?.amount_krw || 0)), reversed};
}
export function billingStatus(data:BillingData,invoice:BillingInvoice,today:string) {
  const s=billingSummary(data,invoice);
  return s.reversed?'정정된 청구':s.excess>0?'초과 연결':s.remaining===0?'납부 완료':invoice.due_on<today?'기한 지남':s.paid>0?'부분 납부':'납부 예정';
}
