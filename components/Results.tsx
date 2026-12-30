import Link from 'next/link';
import {subjects} from '@/lib/homework';
import {linesOf, scoreOf, type ResultItem, type ResultTask} from '@/lib/results';

const day = new Intl.DateTimeFormat('ko-KR', {dateStyle: 'medium', timeZone: 'Asia/Seoul'});

function Info({item}: {item: ResultItem}) {
  return <>
    <strong className="score">{scoreOf(item)}</strong>
    <small>{[item.child, subjects[item.subject]].filter(Boolean).join(' · ')} · <time dateTime={item.submitted_at}>{day.format(new Date(item.submitted_at))}</time> 제출</small>
  </>;
}

export function ResultList({items, base}: {items: ResultItem[]; base: string}) {
  return <ul className="notices">{items.map(item => <li key={item.id}>
    <Link href={`${base}/${item.id}`}><b>{item.title}</b><Info item={item}/>{item.commented && <small>선생님 코멘트 있음</small>}</Link>
  </li>)}</ul>;
}

export function ResultDetail({item, back}: {item: ResultTask; back: string}) {
  return <>
    <Link className="plain" href={back}>목록으로</Link>
    <article className="notice"><h2>{item.title}</h2><Info item={item}/></article>
    {item.feedback.trim() && <section className="notice"><h2>선생님 코멘트</h2><p>{item.feedback}</p></section>}
    <section className="notice"><h2>문제별 결과</h2>
      <ul className="lines">{linesOf(item).map(line => <li key={line.no}>
        <b>{line.no}번</b>
        <span className="state" data-tone={line.right ? 'todo' : 'late'}>{line.right ? '정답' : '오답'}</span>
        {line.points !== undefined && <small>{line.points}점</small>}
        {line.answer !== undefined && <span className="answer">낸 답: {line.answer}</span>}
      </li>)}</ul>
    </section>
  </>;
}
