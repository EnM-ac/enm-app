import {notFound, redirect} from 'next/navigation';
import {NoticeDetail} from '@/components/Notices';
import Room from '@/components/Room';
import {canOpen, isArea, tabOf} from '@/lib/access';
import {loadNotices} from '@/lib/notices';
import {loadLogo} from '@/lib/logo-load';
import {getSession} from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function NoticePage({params}: {params: Promise<{area: string; id: string}>}) {
  const {area, id} = await params;
  const tab = tabOf(area, 'notices');
  if (!isArea(area) || !tab || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const session = await getSession();
  if (session.state !== 'ready' || !canOpen(area, session.role)) redirect('/');
  const items = await loadNotices(id);
  // 없는 공지와 받는 사람이 아닌 공지를 구분해 알려 주지 않는다.
  if (items && !items.length) notFound();
  return <Room area={area} tab={tab} logo={await loadLogo()} switchable={session.role === 'owner'}
    family={session.role === 'parent' ? '/family' : undefined}>
    {items ? <NoticeDetail item={items[0]} base={`/${area}/notices`}/>
      : <p role="alert" className="error">공지를 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p>}
  </Room>;
}
