import {Check, type LucideIcon} from 'lucide-react';
import {dueOf, dueText, stateOf, subjects, type DueItem, type HomeworkItem} from '@/lib/homework';

/** 숙제 상태 글자. 임박하거나 지났으면 남은 시간이나 지난 날을 쓴다. 낼 수 없게 닫힌 숙제는 기한이 지나도 급한 색을 쓰지 않는다. */
export function State({item, now}: {item: DueItem; now: number}) {
  const {label, tone} = stateOf(item, now);
  return <span className="state" data-tone={tone === 'late' && item.open === false ? 'todo' : tone}>
    {item.graded && <Check size={15} strokeWidth={3} aria-hidden="true"/>}{dueOf(item, now) ? dueText(item.due_at, now) : label}
  </span>;
}

/** 정답·오답 표시. 색만으로 알리지 않도록 옆에 글자를 함께 쓴다. */
export const Mark = ({right}: {right: boolean}) =>
  <span className="mark" data-right={right} aria-hidden="true">{right ? '○' : '✕'}</span>;

/** 과목 이름표. 한 글자만 보이므로 과목 이름을 따로 읽어 준다. */
export const Topic = ({subject}: {subject: HomeworkItem['subject']}) =>
  <span className="topic" data-subject={subject} role="img" aria-label={subjects[subject]}>{subjects[subject][0]}</span>;

export const Empty = ({icon: Icon, children}: {icon: LucideIcon; children: React.ReactNode}) =>
  <p className="empty"><Icon size={34} strokeWidth={1.6} aria-hidden="true"/>{children}</p>;
