import {Check, type LucideIcon} from 'lucide-react';
import {stateOf, type HomeworkItem} from '@/lib/homework';

type Item = Parameters<typeof stateOf>[0] & Partial<Pick<HomeworkItem, 'open'>>;

/** 숙제 상태 글자. 낼 수 없게 닫힌 숙제는 기한이 지나도 급한 색을 쓰지 않는다. */
export function State({item}: {item: Item}) {
  const {label, tone} = stateOf(item);
  return <span className="state" data-tone={tone === 'late' && item.open === false ? 'todo' : tone}>
    {item.graded && <Check size={15} strokeWidth={3} aria-hidden="true"/>}{label}
  </span>;
}

/** 정답·오답 표시. 색만으로 알리지 않도록 옆에 글자를 함께 쓴다. */
export const Mark = ({right}: {right: boolean}) =>
  <span className="mark" data-right={right} aria-hidden="true">{right ? '○' : '✕'}</span>;

export const Empty = ({icon: Icon, children}: {icon: LucideIcon; children: React.ReactNode}) =>
  <p className="empty"><Icon size={34} strokeWidth={1.6} aria-hidden="true"/>{children}</p>;
