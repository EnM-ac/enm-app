import Link from 'next/link';
import {homeworkLists} from '@/components/HomeworkLists';
import {State} from '@/components/Marks';
import {Schedule} from '@/components/Schedule';
import {withQuery} from '@/lib/access';
import {dueOf, subjects, when, type HomeworkItem, type HomeworkTask} from '@/lib/homework';
import {dueAll} from '@/lib/schedule';
import type {Stage} from '@/lib/stage';

const Due = ({item}: {item: HomeworkItem}) =>
  <small>{subjects[item.subject]} · <time dateTime={item.due_at}>{when(item.due_at)}</time>까지</small>;

/** 학생 숙제 메뉴. data-due는 화면 전체를 먹색으로 바꾸므로 여기 한 곳에만 붙인다.
    data-stage는 학년별 바탕색이고 목록에만 쓴다. 일정은 모든 학년이 같은 화면이다. now는 페이지가 한 번 읽은 시각, query는 견본 상태다. */
export function HomeworkBoard({items, base, now, stage, view, query = ''}: {
  items: HomeworkItem[]; base: string; now: number; stage: Stage; view?: string | string[]; query?: string;
}) {
  const weekly = view === 'schedule', List = homeworkLists[stage];
  return <div className="board" data-due={dueAll(items, now)} data-stage={weekly ? undefined : stage}>
    <nav aria-label="숙제 보기" className="swap">
      <Link href={withQuery(base, query)} aria-current={weekly ? undefined : 'true'}>목록</Link>
      <Link href={withQuery(base, query, 'view=schedule')} aria-current={weekly ? 'true' : undefined}>일정</Link>
    </nav>
    {weekly ? <Schedule items={items} base={base} now={now} query={query}/> : <List items={items} now={now} link={id => withQuery(`${base}/${id}`, query)}/>}
  </div>;
}

/** 문제 풀이 위쪽의 숙제 카드. 화면 전체는 그대로 두고 급한 숙제면 이 카드만 먹색이다. */
export const SolveCard = ({item, now}: {item: HomeworkTask; now: number}) =>
  <p className="solve-card" data-urgent={dueOf(item, now) ?? undefined}><b>{item.title}</b><State item={item} now={now}/></p>;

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
