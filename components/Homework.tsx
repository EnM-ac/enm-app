import Link from 'next/link';
import {State} from '@/components/Marks';
import {Schedule} from '@/components/Schedule';
import {withQuery} from '@/lib/access';
import {dueOf, subjects, when, type HomeworkItem, type HomeworkTask} from '@/lib/homework';
import {dueAll} from '@/lib/schedule';

const Due = ({item}: {item: HomeworkItem}) =>
  <small>{subjects[item.subject]} · <time dateTime={item.due_at}>{when(item.due_at)}</time>까지</small>;

/** 학생 숙제 메뉴. data-due는 화면 전체를 먹색으로 바꾸므로 여기 한 곳에만 붙인다. now는 페이지가 한 번 읽은 시각, query는 견본 상태다. */
export function HomeworkBoard({items, base, now, view, query = ''}: {
  items: HomeworkItem[]; base: string; now: number; view?: string | string[]; query?: string;
}) {
  const weekly = view === 'schedule';
  return <div className="board" data-due={dueAll(items, now)}>
    <nav aria-label="숙제 보기" className="swap">
      <Link href={withQuery(base, query)} aria-current={weekly ? undefined : 'true'}>목록</Link>
      <Link href={withQuery(base, query, 'view=schedule')} aria-current={weekly ? 'true' : undefined}>일정</Link>
    </nav>
    {weekly ? <Schedule items={items} base={base} now={now} query={query}/> : <HomeworkList items={items} base={base} now={now} query={query}/>}
  </div>;
}

function HomeworkList({items, base, now, query}: {items: HomeworkItem[]; base: string; now: number; query: string}) {
  return <ul className="notices">{items.map(item => <li key={item.id}>
    <Link className="entry" data-urgent={dueOf(item, now) ?? undefined} href={withQuery(`${base}/${item.id}`, query)}>
      <span><b>{item.title}</b><Due item={item}/></span><span><State item={item} now={now}/></span>
    </Link>
  </li>)}</ul>;
}

/** query로 온 화면(목록·일정)에 돌아간다. children은 제출 칸이다. 답과 사진은 제출 칸이 보여 준다. */
export function HomeworkDetail({item, base, now, query = '', children}: {
  item: HomeworkTask; base: string; now: number; query?: string; children: React.ReactNode;
}) {
  return <>
    <Link className="plain" href={withQuery(base, query)}>목록으로</Link>
    <article className="notice" data-urgent={dueOf(item, now) ?? undefined}><h2>{item.title}</h2><State item={item} now={now}/><Due item={item}/>
      {item.instructions && <p>{item.instructions}</p>}
      <small>문제 {item.problems.join(', ')}</small>
      {item.submitted_at && <small>제출 {when(item.submitted_at)}</small>}
    </article>
    {item.graded && <Link className="button" href={`${base.replace(/homework$/, 'results')}/${item.id}`}>결과 보기</Link>}
    {children}
  </>;
}
