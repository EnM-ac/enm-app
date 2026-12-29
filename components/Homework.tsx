import Link from 'next/link';
import {stateOf, subjects, type HomeworkItem, type HomeworkTask} from '@/lib/homework';

const zone = {timeZone: 'Asia/Seoul'};
const day = new Intl.DateTimeFormat('ko-KR', {month: 'long', day: 'numeric', weekday: 'short', ...zone});
const clock = new Intl.DateTimeFormat('ko-KR', {hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...zone});
const when = (value: string) => `${day.format(new Date(value))} ${clock.format(new Date(value))}`;

function Info({item}: {item: HomeworkItem}) {
  const state = stateOf(item);
  return <>
    <span className="state" data-tone={state.tone}>{state.label}</span>
    <small>{subjects[item.subject]} · <time dateTime={item.due_at}>{when(item.due_at)}</time>까지</small>
  </>;
}

export function HomeworkList({items, base}: {items: HomeworkItem[]; base: string}) {
  return <ul className="notices">{items.map(item => <li key={item.id}>
    <Link href={`${base}/${item.id}`}><b>{item.title}</b><Info item={item}/></Link>
  </li>)}</ul>;
}

/** children은 제출 칸이다. 답과 사진은 제출 칸이 보여 준다. */
export function HomeworkDetail({item, base, children}: {item: HomeworkTask; base: string; children: React.ReactNode}) {
  return <>
    <Link className="plain" href={base}>목록으로</Link>
    <article className="notice"><h2>{item.title}</h2><Info item={item}/>
      {item.instructions && <p>{item.instructions}</p>}
      <small>문제 {item.problems.join(', ')}</small>
      {item.submitted_at && <small>제출 {when(item.submitted_at)}</small>}
    </article>
    {item.graded && <Link className="button" href={`${base.replace(/homework$/, 'results')}/${item.id}`}>결과 보기</Link>}
    {children}
  </>;
}
