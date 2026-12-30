import {notFound, redirect} from 'next/navigation';
import Room from '@/components/Room';
import {canOpen, isArea, tabOf} from '@/lib/access';
import {getSession} from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function RoomPage({params}: {params: Promise<{area: string; tab: string}>}) {
  const {area, tab: id} = await params;
  const tab = tabOf(area, id);
  if (!isArea(area) || !tab) notFound();
  const session = await getSession();
  // 로그인 전, 확인 실패, 다른 역할이면 첫 화면이 알맞은 안내로 보낸다.
  if (session.state !== 'ready' || !canOpen(area, session.role)) redirect('/');
  return <Room area={area} tab={tab} switchable={session.role === 'owner'}
    family={session.role === 'parent' ? '/family' : undefined}/>;
}
