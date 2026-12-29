import {notFound} from 'next/navigation';
import {ResultDetail} from '@/components/Results';
import Room from '@/components/Room';
import {isArea, resultsTab} from '@/lib/access';
import {sampleResults} from '@/lib/sample';

export const dynamic = 'force-dynamic';

export default async function PreviewResult({params, searchParams}: {
  params: Promise<{area: string; id: string}>; searchParams: Promise<{child?: string | string[]}>;
}) {
  const {area, id} = await params;
  if (process.env.VERCEL_ENV === 'production' || !isArea(area)) notFound();
  const item = sampleResults(area, Date.now()).find(r => r.id === id);
  if (!item) notFound();
  const tab = resultsTab(area);
  // 학부모가 보던 자녀의 목록으로 돌아간다.
  const {child} = await searchParams;
  const back = `/preview/${area}/${tab.id}` + (area === 'parent' && typeof child === 'string' ? `?child=${encodeURIComponent(child)}` : '');
  return <Room area={area} tab={tab} base="/preview" switchable sample family={area === 'parent' ? '/preview/family' : undefined}>
    <ResultDetail item={item} back={back}/>
  </Room>;
}
