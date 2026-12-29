import {notFound, redirect} from 'next/navigation';
import {ResultDetail} from '@/components/Results';
import Room from '@/components/Room';
import {canOpen, isArea, resultsTab} from '@/lib/access';
import {loadResult} from '@/lib/results-load';
import {getSession} from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function ResultPage({params}: {params: Promise<{area: string; id: string}>}) {
  const {area, id} = await params;
  if (!isArea(area) || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) notFound();
  const session = await getSession();
  if (session.state !== 'ready' || !canOpen(area, session.role)) redirect('/');
  const items = await loadResult(id);
  if (items && !items.length) notFound();
  const tab = resultsTab(area);
  return <Room area={area} tab={tab} switchable={session.role === 'owner'} family={session.role === 'parent' ? '/family' : undefined}>
    {items ? <ResultDetail item={items[0]} back={`/${area}/${tab.id}`}/>
      : <p role="alert" className="error">결과를 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p>}
  </Room>;
}
