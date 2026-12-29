import Link from 'next/link';
import {State} from '@/components/Marks';
import {subjects, when, type HomeworkItem, type HomeworkTask} from '@/lib/homework';

const Due = ({item}: {item: HomeworkItem}) =>
  <small>{subjects[item.subject]} · <time dateTime={item.due_at}>{when(item.due_at)}</time>까지</small>;

export function HomeworkList({items, base}: {items: HomeworkItem[]; base: string}) {
  return <ul className="notices">{items.map(item => <li key={item.id}>
    <Link className="entry" href={`${base}/${item.id}`}>
      <span><b>{item.title}</b><Due item={item}/></span><span><State item={item}/></span>
    </Link>
  </li>)}</ul>;
}

/** children은 제출 칸이다. 답과 사진은 제출 칸이 보여 준다. */
export function HomeworkDetail({item, base, children}: {item: HomeworkTask; base: string; children: React.ReactNode}) {
  return <>
    <Link className="plain" href={base}>목록으로</Link>
    <article className="notice"><h2>{item.title}</h2><State item={item}/><Due item={item}/>
      {item.instructions && <p>{item.instructions}</p>}
      <small>문제 {item.problems.join(', ')}</small>
      {item.submitted_at && <small>제출 {when(item.submitted_at)}</small>}
    </article>
    {item.graded && <Link className="button" href={`${base.replace(/homework$/, 'results')}/${item.id}`}>결과 보기</Link>}
    {children}
  </>;
}
