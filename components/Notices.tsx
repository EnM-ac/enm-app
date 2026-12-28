import Link from 'next/link';
import type {NoticeItem} from '@/lib/notices';

const subjects = {english: '영어', math: '수학'};
const day = new Intl.DateTimeFormat('ko-KR', {dateStyle: 'medium', timeZone: 'Asia/Seoul'});

function Info({item}: {item: NoticeItem}) {
  const parts = [item.subject ? subjects[item.subject] : '전체 과목', ...item.children];
  return <small>{parts.join(' · ')} · <time dateTime={item.published_at}>{day.format(new Date(item.published_at))}</time></small>;
}

export function NoticeList({items, base}: {items: NoticeItem[]; base: string}) {
  return <ul className="notices">{items.map(item => <li key={item.id}>
    <Link href={`${base}/${item.id}`}><b>{item.title}</b><Info item={item}/></Link>
  </li>)}</ul>;
}

/** 읽기 전용. 댓글과 답장은 만들지 않는다. */
export function NoticeDetail({item, base}: {item: NoticeItem; base: string}) {
  return <>
    <Link className="plain" href={base}>목록으로</Link>
    <article className="notice"><h2>{item.title}</h2><Info item={item}/><p>{item.body}</p></article>
  </>;
}
