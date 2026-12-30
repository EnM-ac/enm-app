import {notFound, redirect} from 'next/navigation';
import {ResultDetail} from '@/components/Results';
import Room from '@/components/Room';
import {canOpen, isArea, resultsTab} from '@/lib/access';
import {loadResult} from '@/lib/results-load';
import {loadLogo} from '@/lib/logo-load';
import {getSession} from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function ResultPage({params, searchParams}: {
  params: Promise<{area: string; id: string}>; searchParams: Promise<{child?: string | string[]}>;
}) {
  const {area, id} = await params;
  if (!isArea(area) || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) notFound();
  const session = await getSession();
  if (session.state !== 'ready' || !canOpen(area, session.role)) redirect('/');
  const items = await loadResult(id);
  if (items && !items.length) notFound();
  const tab = resultsTab(area);
  // 학부모가 보던 자녀의 목록으로 돌아간다.
  const {child} = await searchParams;
  const back = `/${area}/${tab.id}` + (area === 'parent' && typeof child === 'string' ? `?child=${encodeURIComponent(child)}` : '');
  return <Room area={area} tab={tab} logo={await loadLogo()} switchable={session.role === 'owner'} family={session.role === 'parent' ? '/family' : undefined}>
    {items ? <ResultDetail item={items[0]} back={back}/>
      : <p role="alert" className="error">결과를 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p>}
  </Room>;
}
