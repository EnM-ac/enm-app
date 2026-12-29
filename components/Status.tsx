import Link from 'next/link';
import {Check, ClipboardList} from 'lucide-react';
import {ChildPicker} from '@/components/ChildPicker';
import {Empty, State, Topic} from '@/components/Marks';
import {dueOf, dueText, seoulDay, stateOf, subjects, when} from '@/lib/homework';
import {scoreOf} from '@/lib/results';
import {urgentFirst, weekDays} from '@/lib/schedule';
import {isLate, type ChildStatus, type StatusItem} from '@/lib/status';

function Row({item, now}: {item: StatusItem; now: number}) {
  return <><span>
    <b>{item.title}</b>
    <small>{subjects[item.subject]} · <time dateTime={item.due_at}>{when(item.due_at)}</time>까지</small>
    {item.submitted_at && <small><time dateTime={item.submitted_at}>{when(item.submitted_at)}</time> 제출{isLate(item) && ' · 기한 뒤 제출'}</small>}
    {item.commented && <small>선생님 코멘트 있음</small>}
  </span><span>
    <State item={item} now={now}/>
    {item.graded && <strong className="score">{scoreOf(item)}</strong>}
  </span></>;
}

/** 이번 주 7칸 표. 기한 날짜 칸에 숙제마다 하나씩 쌓는다. */
function Week({items, now}: {items: StatusItem[]; now: number}) {
  const days = weekDays(now).map(d => ({...d, due: items.filter(item => seoulDay(Date.parse(item.due_at)) === d.day)}));
  const rows = Math.max(2, ...days.map(d => d.due.length));
  return <section aria-label="이번 주 숙제">
    <ol className="week">{days.map(({day, name, date, today, due}) => <li key={day} aria-label={`${name}요일 ${date}일`} aria-current={today ? 'date' : undefined}>
      <small>{name}</small><b>{date}</b>
      {due.map(item => <Cell key={item.id} item={item} now={now}/>)}
      {Array.from({length: rows - due.length}, (_, i) => <span key={i} className="cell" aria-hidden="true"/>)}
    </li>)}</ol>
    <p className="legend" aria-hidden="true">
      <span><span className="cell" data-done="true"><Check size={13} strokeWidth={3}/></span>냈어요</span>
      <span><span className="cell" data-subject="math">수</span>기한 전</span>
      <span><span className="cell" data-urgent="soon">수</span>임박</span>
      <span><span className="cell" data-urgent="late">!</span>지남</span>
    </p>
  </section>;
}

function Cell({item, now}: {item: StatusItem; now: number}) {
  const due = dueOf(item, now), {label, tone} = stateOf(item, now), done = tone === 'done';
  const text = [item.title, subjects[item.subject], due ? dueText(item.due_at, now) : label, isLate(item) && '기한 뒤 제출'].filter(Boolean).join(', ');
  return <span className="cell" role="img" aria-label={text} title={text} data-done={done || undefined} data-urgent={due ?? undefined}
    data-subject={done || due ? undefined : item.subject}>{done ? <Check size={18} strokeWidth={3}/> : due === 'late' ? '!' : subjects[item.subject][0]}</span>;
}

/** 자녀별 제출 현황. 채점된 숙제만 결과를 열 수 있다. query는 견본 상태를 이어 준다. */
export function StatusBoard({items, current, base, results, now, query = ''}: {
  items: ChildStatus[]; current: ChildStatus; base: string; results: string; now: number; query?: string;
}) {
  const urgent = urgentFirst(current.homework, now), rest = current.homework.filter(item => !dueOf(item, now));
  return <>
    <ChildPicker items={items} current={current} base={base} query={query}/>
    {!current.homework.length && <Empty icon={ClipboardList}>아직 볼 수 있는 숙제가 없어요.</Empty>}
    {current.homework.length > 0 && <Week items={current.homework} now={now}/>}
    {urgent.length > 0 && <section className="todo"><h3>확인할 숙제</h3>
      <ul>{urgent.map(item => <li key={item.id} data-urgent={dueOf(item, now) ?? undefined}>
        <Topic subject={item.subject}/>
        <span><b>{item.title}</b><small><time dateTime={item.due_at}>{when(item.due_at)}</time>까지</small></span>
        <State item={item} now={now}/>
      </li>)}</ul>
    </section>}
    {rest.length > 0 && <section className="todo"><h3>{urgent.length ? '나머지 숙제' : '숙제 목록'}</h3>
      <ul className="notices">{rest.map(item => <li key={item.id}>
        {item.graded ? <Link className="entry" href={`${results}/${item.id}?child=${current.id}`}><Row item={item} now={now}/></Link> : <div className="notice entry"><Row item={item} now={now}/></div>}
      </li>)}</ul>
    </section>}
  </>;
}
