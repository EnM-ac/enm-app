import {notFound, redirect} from 'next/navigation';
import {HomeworkList} from '@/components/Homework';
import {NoticeList} from '@/components/Notices';
import Room from '@/components/Room';
import {canOpen, isArea, tabOf} from '@/lib/access';
import {loadHomework} from '@/lib/homework-load';
import {loadNotices} from '@/lib/notices';
import {getSession} from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function RoomPage({params}: {params: Promise<{area: string; tab: string}>}) {
  const {area, tab: id} = await params;
  const tab = tabOf(area, id);
  if (!isArea(area) || !tab) notFound();
  const session = await getSession();
  // 로그인 전, 확인 실패, 다른 역할이면 첫 화면이 알맞은 안내로 보낸다.
  if (session.state !== 'ready' || !canOpen(area, session.role)) redirect('/');
  const notices = id === 'notices' ? await loadNotices() : undefined;
  const homework = id === 'homework' ? await loadHomework() : undefined;
  return <Room area={area} tab={tab} switchable={session.role === 'owner'}
    family={session.role === 'parent' ? '/family' : undefined}>
    {notices === null ? <p role="alert" className="error">공지를 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p>
      : homework === null ? <p role="alert" className="error">숙제를 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p>
      : notices?.length ? <NoticeList items={notices} base={`/${area}/notices`}/>
      : homework?.length ? <HomeworkList items={homework} base={`/${area}/homework`}/> : undefined}
  </Room>;
}
