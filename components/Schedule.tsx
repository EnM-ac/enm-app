import Link from 'next/link';
import {Check, Circle, CircleCheck} from 'lucide-react';
import {Empty, State, Topic} from '@/components/Marks';
import {withQuery} from '@/lib/access';
import {dueOf, seoulDay, stateOf, subjects, when, type HomeworkItem} from '@/lib/homework';
import {schedule, weekDays} from '@/lib/schedule';

/** 학생 숙제 일정: 이번 주 요일, 기한 순서, 이번 주에 낸 숙제. */
export function Schedule({items, base, now, query}: {items: HomeworkItem[]; base: string; now: number; query: string}) {
  const {ahead, handed} = schedule(items, now);
  const link = (id: string) => withQuery(`${base}/${id}`, query, 'view=schedule');
  return <>
    <nav aria-label="이번 주" className="days">{weekDays(now).map(({day, name, date, today}) => {
      const due = [...ahead, ...handed].filter(item => seoulDay(Date.parse(item.due_at)) === day);
      const label = <><small>{name}</small><b>{date}</b></>, current = today ? 'date' : undefined;
      return due.length
        ? <a key={day} href={`#homework-${due[0].id}`} aria-current={current} aria-label={`${name}요일 ${date}일, 숙제 ${due.length}개로 이동`}>{label}</a>
        : <span key={day} aria-current={current}>{label}</span>;
    })}</nav>
    {ahead.length ? <ol className="stops">{ahead.map(item => <li key={item.id} id={`homework-${item.id}`}>
      <Link href={link(item.id)} data-urgent={dueOf(item, now) ?? undefined}>
        <Topic subject={item.subject}/>
        <span>
          <small><time dateTime={item.due_at}>{when(item.due_at)}</time>까지{(dueOf(item, now) || stateOf(item, now).tone === 'late') && <> · <State item={item} now={now}/></>}</small>
          <b>{item.title}</b>
        </span>
        <Circle size={24} strokeWidth={1.5} role="img" aria-label="미제출"/>
      </Link>
    </li>)}</ol> : <Empty icon={CircleCheck}>지금 낼 숙제가 없어요.</Empty>}
    {handed.length > 0 && <section className="handed"><h2>이번 주에 낸 숙제</h2>
      <ul>{handed.map(item => <li key={item.id} id={`homework-${item.id}`}><Link href={link(item.id)}>
        <span className="mark" data-right="true"><Check size={15} strokeWidth={3} aria-hidden="true"/></span>
        <span><b>{item.title}</b><small>{subjects[item.subject]} · <time dateTime={item.submitted_at!}>{when(item.submitted_at!)}</time> 제출{item.graded && ' · 채점 완료'}</small></span>
      </Link></li>)}</ul>
    </section>}
  </>;
}
