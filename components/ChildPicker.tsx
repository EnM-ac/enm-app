import Link from 'next/link';
import {withQuery} from '@/lib/access';

type Child = {id: string; name: string};

/** 자녀가 2명 이상일 때만 전환 버튼을 보여 준다. query는 견본 상태를 이어 준다. */
export function ChildPicker({items, current, base, query = ''}: {items: Child[]; current: Child; base: string; query?: string}) {
  return <>
    {items.length > 1 && <nav aria-label="자녀 선택" className="switch children">{items.map(child =>
      <Link key={child.id} href={withQuery(base, `child=${child.id}`, query)} aria-current={child.id === current.id ? 'true' : undefined}>{child.name}</Link>)}</nav>}
    <h2 className="child-name">{current.name}</h2>
  </>;
}
