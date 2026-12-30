import Link from 'next/link';
import {Check, ChevronRight, Circle} from 'lucide-react';
import {Scene} from '@/components/Scene';
import {State, Topic} from '@/components/Marks';
import {dueOf, onDay, stateOf, subjects, when, type HomeworkItem} from '@/lib/homework';
import {agendaOf, mainOf, sortHomework} from '@/lib/schedule';
import type {Stage} from '@/lib/stage';

type Props = {items: HomeworkItem[]; now: number; link: (id: string) => string};
type Row = (item: HomeworkItem) => React.ReactNode;

const recent = 5;
const Done = () => <span className="tick"><Check size={16} strokeWidth={3} aria-hidden="true"/></span>;
const Until = ({item, full = false}: {item: HomeworkItem; full?: boolean}) =>
  <><time dateTime={item.due_at}>{(full ? when : onDay)(item.due_at)}</time>까지</>;
/** 임박하거나 지났으면 남은 시간이나 지난 날, 아니면 기한. 닫힌 숙제는 상태를 쓴다. */
const Left = ({item, now, full}: {item: HomeworkItem; now: number; full?: boolean}) =>
  dueOf(item, now) || !item.open ? <State item={item} now={now}/> : <Until item={item} full={full}/>;

/** 끝낸 숙제에서 최근 5개를 뺀 나머지 */
const More = ({items, row}: {items: HomeworkItem[]; row: Row}) => items.length > recent && <details className="more">
  <summary><span>더 보기 {items.length - recent}개</span><span>접기</span></summary><ul>{items.slice(recent).map(row)}</ul>
</details>;

const Progress = ({week: {done, total}}: {week: {done: number; total: number}}) =>
  <div className="bar" role="img" aria-label={`이번 주 숙제 ${total}개 중 ${done}개 제출`}><i style={{width: `${done / total * 100}%`}}/></div>;

/** 목록 화면의 머리글. 화면마다 h1은 하나다. */
export function HomeworkHead({items, now, stage}: {items: HomeworkItem[]; now: number; stage: Stage}) {
  const {left, week} = sortHomework(items, now);
  if (stage === 'lower') return <div className="hw-hello"><Scene/><h1>{left.length ? `숙제가 ${left.length}개 남았어요` : '숙제를 다 했어요'}</h1></div>;
  if (stage === 'high') return <div className="hw-band"><h1>숙제</h1>
    <p>{week.total ? `이번 주 ${week.done}/${week.total} 제출` : left.length ? `${left.length}개 남았어요` : '숙제를 다 했어요'}</p>
    {week.total > 0 && <Progress week={week}/>}
  </div>;
  return <h1>숙제</h1>;
}

/** 초등 저학년: 숙제 하나에 카드 하나. 남은 숙제가 없으면 머리글의 캐릭터와 문장만 보인다. */
function Lower({items, now, link}: Props) {
  const {left, closed, finished} = sortHomework(items, now);
  if (!left.length) return null;
  const card: Row = item => {
    const done = stateOf(item, now).tone === 'done';
    return <li key={item.id}><Link href={link(item.id)} data-off={done || !item.open || undefined} data-urgent={dueOf(item, now) ?? undefined}>
      {done ? <Done/> : <Topic subject={item.subject}/>}
      <span><b>{item.title}</b>{!done && <small><Left item={item} now={now}/></small>}</span>
      {done ? <em>다 했어요</em> : item.open && <span className="go">하기</span>}
    </Link></li>;
  };
  return <div className="hw-lower"><ul>{[...left, ...closed, ...finished.slice(0, recent)].map(card)}</ul><More items={finished} row={card}/></div>;
}

/** 초등 고학년: 얇은 선으로 나눈 상자 하나, 끝낸 숙제는 아래 상자. */
function Upper({items, now, link}: Props) {
  const {left, closed, finished, week} = sortHomework(items, now);
  const line: Row = item => {
    const done = stateOf(item, now).tone === 'done';
    return <li key={item.id}><Link href={link(item.id)} data-urgent={dueOf(item, now) ?? undefined}>
      <Topic subject={item.subject}/>
      <span><b>{item.title}</b><small>{done ? <State item={item} now={now}/> : <><Left item={item} now={now} full/>{dueOf(item, now) === 'late' && ' · 지금이라도 낼 수 있어요'}</>}</small></span>
      {done ? <Done/> : <ChevronRight size={20} aria-hidden="true"/>}
    </Link></li>;
  };
  return <div className="hw-upper">
    <p><b>{left.length ? `${left.length}개 남았어요` : '숙제를 다 했어요'}</b>{week.total > 0 && <span>이번 주 {week.total}개 중 {week.done}개</span>}</p>
    {week.total > 0 && <Progress week={week}/>}
    {left.length + closed.length > 0 && <ul>{[...left, ...closed].map(line)}</ul>}
    {finished.length > 0 && <><h2>끝낸 숙제 {finished.length}개</h2>
      <ul>{finished.slice(0, recent).map(line)}</ul><More items={finished} row={line}/></>}
  </div>;
}

/** 중학생: 세로선을 따라 끝낸 숙제, 큰 카드 하나, 나머지 숙제. */
function Middle({items, now, link}: Props) {
  const {left, closed, finished, week} = sortHomework(items, now), main = mainOf(left, now);
  const line: Row = item => {
    const done = stateOf(item, now).tone === 'done';
    return <li key={item.id} data-done={done || undefined}><Link href={link(item.id)} data-urgent={dueOf(item, now) ?? undefined}>
      <b>{item.title}</b><small>{done ? stateOf(item, now).label : <Left item={item} now={now}/>}</small>
    </Link>{done && <Done/>}</li>;
  };
  return <div className="hw-middle">
    <p>{[week.total > 0 && `이번 주 숙제 ${week.total}개 중 ${week.done}개 냈어요`, !main && '숙제를 다 했어요'].filter(Boolean).join(' · ') || `${left.length}개 남았어요`}</p>
    <More items={finished} row={line}/>
    <ol>
      {finished.slice(0, recent).reverse().map(line)}
      {main && <li key={main.id} data-main><Link href={link(main.id)} data-urgent={dueOf(main, now) ?? undefined}>
        {dueOf(main, now) && <State item={main} now={now}/>}
        <b>{main.title}</b><small>{subjects[main.subject]} · <Until item={main} full/></small>
        <span className="go">{dueOf(main, now) === 'late' ? '지금이라도 제출하기' : '제출하기'}</span>
      </Link></li>}
      {[...left.filter(item => item !== main), ...closed].map(line)}
    </ol>
  </div>;
}

/** 고등학생: 상자 없이 기한 지난, 오늘까지, 다가오는, 닫힌, 끝낸 순서로 나눈 목록. */
function High({items, now, link}: Props) {
  const {left, closed, finished} = sortHomework(items, now), {late, today, ahead} = agendaOf(left, now);
  const line: Row = item => {
    const done = stateOf(item, now).tone === 'done';
    return <li key={item.id}><Link href={link(item.id)} data-urgent={dueOf(item, now) ?? undefined}>
      {done ? <Done/> : <Circle size={26} strokeWidth={1.75} role="img" aria-label="미제출"/>}
      <span><b>{item.title}</b><small>{subjects[item.subject]}{done && ` · ${stateOf(item, now).label}`}</small></span>
      {!done && <small><Left item={item} now={now}/></small>}
    </Link></li>;
  };
  const groups = [['기한 지난 숙제', late], ['오늘까지', today], ['다가오는 숙제', ahead], ['지금 낼 수 없는 숙제', closed]] as const;
  return <div className="hw-high">
    {groups.map(([name, list]) => list.length > 0 && <section key={name}><h2>{name}</h2><ul>{list.map(line)}</ul></section>)}
    {finished.length > 0 && <section className="over"><h2>끝낸 숙제 {finished.length}개</h2>
      <ul>{finished.slice(0, recent).map(line)}</ul><More items={finished} row={line}/></section>}
  </div>;
}

export const homeworkLists: Record<Stage, (props: Props) => React.ReactNode> = {lower: Lower, upper: Upper, middle: Middle, high: High};
