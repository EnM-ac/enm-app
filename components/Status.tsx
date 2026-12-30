import Link from 'next/link';
import {stateOf, subjects, when} from '@/lib/homework';
import {scoreOf} from '@/lib/results';
import {isLate, type ChildStatus, type StatusItem} from '@/lib/status';

function Row({item}: {item: StatusItem}) {
  const state = stateOf(item);
  return <>
    <b>{item.title}</b>
    <span className="state" data-tone={state.tone}>{state.label}</span>
    {item.graded && <strong className="score">{scoreOf(item)}</strong>}
    <small>{subjects[item.subject]} · <time dateTime={item.due_at}>{when(item.due_at)}</time>까지</small>
    {item.submitted_at && <small><time dateTime={item.submitted_at}>{when(item.submitted_at)}</time> 제출{isLate(item) && ' · 기한 뒤 제출'}</small>}
    {item.commented && <small>선생님 코멘트 있음</small>}
  </>;
}

/** 자녀별 제출 현황. 채점된 숙제만 결과를 열 수 있다. */
export function StatusBoard({items, current, base, results}: {items: ChildStatus[]; current: ChildStatus; base: string; results: string}) {
  return <>
    {items.length > 1 && <nav aria-label="자녀 선택" className="switch children">{items.map(child =>
      <Link key={child.id} href={`${base}?child=${child.id}`} aria-current={child.id === current.id ? 'true' : undefined}>{child.name}</Link>)}</nav>}
    <h2 className="child-name">{current.name}</h2>
    {current.homework.length ? <ul className="notices">{current.homework.map(item => <li key={item.id}>
      {item.graded ? <Link href={`${results}/${item.id}?child=${current.id}`}><Row item={item}/></Link> : <div className="notice"><Row item={item}/></div>}
    </li>)}</ul> : <p className="empty">아직 볼 수 있는 숙제가 없어요.</p>}
  </>;
}
