/** Shared deterministic validation. Database transactions remain authoritative. */
export type Subject = 'english' | 'math';
export type TeamRole = 'owner' | 'english_lead' | 'ops' | 'teacher';
export type SessionStatus = 'scheduled' | 'completed' | 'cancelled' | 'absent';

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function instant(value: string): number {
  if (!/(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
    throw new Error('시간대가 포함된 날짜와 시간이 필요해요.');
  }
  const result = Date.parse(value);
  if (!Number.isFinite(result)) throw new Error('유효한 날짜와 시간을 입력해주세요.');
  return result;
}

/** Interpret an HTML datetime-local value in Korea, independently of server TZ. */
export function kstDateTimeToUtc(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) throw new Error('날짜와 시간을 모두 입력해주세요.');
  const [, y, mo, d, h, mi, s = '00'] = match;
  const parts = [y, mo, d, h, mi, s].map(Number);
  const [year, month, day, hour, minute, second] = parts;
  if (year < 1000 || month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    throw new Error('유효한 날짜와 시간을 입력해주세요.');
  }
  const local = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (local.getUTCFullYear() !== year || local.getUTCMonth() !== month - 1 || local.getUTCDate() !== day) {
    throw new Error('존재하지 않는 날짜예요.');
  }
  return new Date(local.getTime() - KST_OFFSET_MS).toISOString();
}

export function utcToKstDateTime(value: string): string {
  return new Date(instant(value) + KST_OFFSET_MS).toISOString().slice(0, 16);
}

export function utcToKstDate(value: string): string {
  return utcToKstDateTime(value).slice(0, 10);
}

export type SessionTime = { starts_at: string; ends_at: string };

/** Explicit end dates allow an evening class to end after midnight. */
export function buildWeeklySessions(startLocal: string, endLocal: string, count: number): SessionTime[] {
  if (!Number.isInteger(count) || count < 1 || count > 32) {
    throw new Error('반복 횟수는 1회에서 32회 사이로 입력해주세요.');
  }
  const start = instant(kstDateTimeToUtc(startLocal));
  const end = instant(kstDateTimeToUtc(endLocal));
  if (end <= start) throw new Error('종료 시간은 시작 시간보다 늦어야 해요.');
  return Array.from({ length: count }, (_, index) => ({
    starts_at: new Date(start + index * WEEK_MS).toISOString(),
    ends_at: new Date(end + index * WEEK_MS).toISOString(),
  }));
}

export type ScheduleItem = SessionTime & {
  id?: string;
  teacher_id: string;
  student_id: string;
  status: SessionStatus;
};

/** Adjacent classes are allowed; both student and teacher conflicts are blocked. */
export function assertNoScheduleOverlap(candidate: ScheduleItem, existing: readonly ScheduleItem[]): void {
  const startsAt = instant(candidate.starts_at);
  const endsAt = instant(candidate.ends_at);
  if (endsAt <= startsAt) throw new Error('종료 시간은 시작 시간보다 늦어야 해요.');
  if (!['scheduled', 'completed'].includes(candidate.status)) return;
  const overlap = existing.some((other) =>
    !(candidate.id && candidate.id === other.id) &&
    ['scheduled', 'completed'].includes(other.status) &&
    (other.teacher_id === candidate.teacher_id || other.student_id === candidate.student_id) &&
    startsAt < instant(other.ends_at) && endsAt > instant(other.starts_at),
  );
  if (overlap) throw new Error('강사 또는 학생의 다른 수업과 시간이 겹쳐요.');
}

export function parseIntegerKRW(value: unknown, options: { allowZero?: boolean } = {}): number {
  if (typeof value !== 'number' && typeof value !== 'string') throw new Error('금액을 원 단위 정수로 입력해주세요.');
  const normalized = typeof value === 'string' ? value.trim() : value;
  if (typeof normalized === 'string' && !/^\d+$/.test(normalized)) {
    throw new Error('금액을 원 단위 정수로 입력해주세요.');
  }
  const amount = Number(normalized);
  if (!Number.isSafeInteger(amount) || amount < (options.allowZero ? 0 : 1)) {
    throw new Error(options.allowZero ? '금액은 0원 이상의 정수여야 해요.' : '금액은 1원 이상의 정수여야 해요.');
  }
  return amount;
}

export type MoneyEntry = {
  id: string;
  kind: 'charge' | 'payment' | 'refund' | 'reversal';
  amount_krw: number;
  reverses_id?: string | null;
  refund_of_id?: string | null;
};

/** Read a complete ledger, including reversals. A positive balance is unpaid. */
export function calculateBalance(entries: readonly MoneyEntry[]): number {
  const rows = new Map<string, MoneyEntry>();
  const reversed = new Set<string>();
  const direction = { charge: 1, payment: -1, refund: 1 } as const;
  for (const entry of entries) {
    parseIntegerKRW(entry.amount_krw);
    if (rows.has(entry.id)) throw new Error('중복된 수납 기록이에요.');
    rows.set(entry.id, entry);
  }
  for (const entry of entries.filter((row) => row.kind === 'reversal')) {
    const original = entry.reverses_id ? rows.get(entry.reverses_id) : undefined;
    if (!original || original.kind === 'reversal' || original.amount_krw !== entry.amount_krw) {
      throw new Error('정정은 원거래 전체 금액을 참조해야 해요.');
    }
    if (reversed.has(original.id)) throw new Error('이미 정정된 거래예요.');
    reversed.add(original.id);
  }
  const refunds = new Map<string, number>();
  for (const entry of entries.filter((row) => row.kind === 'refund')) {
    const payment = entry.refund_of_id ? rows.get(entry.refund_of_id) : undefined;
    if (!payment || payment.kind !== 'payment') throw new Error('환불은 원수납을 지정해야 해요.');
    if (reversed.has(entry.id)) continue;
    if (reversed.has(payment.id)) throw new Error('유효한 환불이 있는 수납은 정정할 수 없어요.');
    const total = (refunds.get(payment.id) ?? 0) + entry.amount_krw;
    if (!Number.isSafeInteger(total) || total > payment.amount_krw) throw new Error('환불 합계가 원수납을 초과해요.');
    refunds.set(payment.id, total);
  }
  const balance = entries.reduce((total, entry) => {
    if (entry.kind === 'reversal') {
      const original = rows.get(entry.reverses_id!)!;
      return total - BigInt(direction[original.kind as keyof typeof direction]) * BigInt(entry.amount_krw);
    }
    return total + BigInt(direction[entry.kind]) * BigInt(entry.amount_krw);
  }, 0n);
  if (balance > BigInt(Number.MAX_SAFE_INTEGER) || balance < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new Error('금액 합계가 계산 가능한 범위를 초과해요.');
  }
  return Number(balance);
}

type StaffMember = { id: string; role: TeamRole; active: boolean; name: string };
type ApprovalScope = Pick<StaffMember, 'role' | 'active'> & { approval_subject: Subject | null };

// The subjects a teacher can teach and the one they can approve are independent.
export function canApproveMaterial(person: ApprovalScope, subject: Subject): boolean {
  return person.active && person.role === 'owner' && person.approval_subject === subject;
}

export function approverNames(staff: (ApprovalScope & { name: string })[], subject: Subject): string {
  return staff.filter(person => canApproveMaterial(person, subject))
    .map(person => person.name).join(' · ') || '미지정';
}

export function staffRoleLabel(person: ApprovalScope): string {
  if (!person.active) return '비활성';
  if (person.role === 'ops') return '운영 담당';
  if (person.role === 'teacher') return '강사';
  if (person.role === 'english_lead') return '영어 강사';
  if (canApproveMaterial(person, 'math')) return '수학 책임 · 최고 관리자';
  if (canApproveMaterial(person, 'english')) return '영어 책임 · 최고 관리자';
  return '최고 관리자';
}

export function activeRoster<T extends { active: boolean }>(staff: T[]): T[] {
  return staff.filter(person => person.active);
}

export function canAssignTeacher(
  teacher: Pick<StaffMember, 'id' | 'active'> & {subjects: Subject[]},
  subject: Subject,
  actor: Pick<StaffMember, 'id' | 'role' | 'active'>,
): boolean {
  return actor.active && teacher.active && teacher.subjects.includes(subject)
    && (actor.role === 'owner' || actor.role === 'ops' || actor.id === teacher.id);
}

// Keep the original CS lead (db/schema.sql) when they become a co-owner.
// This is a form default only. Access is always checked by role.
const originalCsLead = '00000000-0000-4000-8000-000000000003';
export function defaultCsAssignee(staff: StaffMember[], actor: StaffMember): string {
  if (actor.role !== 'owner' && actor.role !== 'ops') return actor.id;
  return staff.find(person => person.active && person.role === 'ops')?.id
    ?? staff.find(person => person.active && person.role === 'owner' && person.id === originalCsLead)?.id
    ?? actor.id;
}

export type LessonCredit = { id: string; consumed_by_id: string | null };

export type CreditSession = {
  id: string;
  credit_id: string;
  starts_at: string;
  status: SessionStatus;
  consumes_credit: boolean;
};

/** Recompute after attendance edits; a paid absence and makeup still use one credit. */
export function reconcileLessonCredit(
  credit: LessonCredit,
  sessions: readonly CreditSession[],
): LessonCredit {
  const consumers = sessions.filter((session) =>
    session.credit_id === credit.id && session.consumes_credit &&
    (session.status === 'completed' || session.status === 'absent'),
  );
  const consumedBy = [...consumers].sort((a, b) => instant(a.starts_at) - instant(b.starts_at) || a.id.localeCompare(b.id))[0];
  return { ...credit, consumed_by_id: consumedBy?.id ?? null };
}

export function countConsumedCredits(credits: readonly LessonCredit[]): number {
  return new Set(credits.filter((credit) => credit.consumed_by_id !== null).map((credit) => credit.id)).size;
}
