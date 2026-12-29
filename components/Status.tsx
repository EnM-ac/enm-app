import Link from 'next/link';
import {ClipboardList} from 'lucide-react';
import {ChildPicker} from '@/components/ChildPicker';
import {Empty, State} from '@/components/Marks';
import {subjects, when} from '@/lib/homework';
import {scoreOf} from '@/lib/results';
import {isLate, type ChildStatus, type StatusItem} from '@/lib/status';

function Row({item}: {item: StatusItem}) {
  return <><span>
    <b>{item.title}</b>
    <small>{subjects[item.subject]} · <time dateTime={item.due_at}>{when(item.due_at)}</time>까지</small>
    {item.submitted_at && <small><time dateTime={item.submitted_at}>{when(item.submitted_at)}</time> 제출{isLate(item) && ' · 기한 뒤 제출'}</small>}
    {item.commented && <small>선생님 코멘트 있음</small>}
  </span><span>
    <State item={item}/>
    {item.graded && <strong className="score">{scoreOf(item)}</strong>}
  </span></>;
}

/** 자녀별 제출 현황. 채점된 숙제만 결과를 열 수 있다. */
export function StatusBoard({items, current, base, results}: {items: ChildStatus[]; current: ChildStatus; base: string; results: string}) {
  return <>
    <ChildPicker items={items} current={current} base={base}/>
    {current.homework.length ? <ul className="notices">{current.homework.map(item => <li key={item.id}>
      {item.graded ? <Link className="entry" href={`${results}/${item.id}?child=${current.id}`}><Row item={item}/></Link> : <div className="notice entry"><Row item={item}/></div>}
    </li>)}</ul> : <Empty icon={ClipboardList}>아직 볼 수 있는 숙제가 없어요.</Empty>}
  </>;
}
