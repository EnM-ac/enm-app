import {notFound} from 'next/navigation';
import {ResultDetail} from '@/components/Results';
import Room from '@/components/Room';
import {isArea, resultsTab} from '@/lib/access';
import {sampleResults} from '@/lib/sample';

export const dynamic = 'force-dynamic';

export default async function PreviewResult({params}: {params: Promise<{area: string; id: string}>}) {
  const {area, id} = await params;
  if (process.env.VERCEL_ENV === 'production' || !isArea(area)) notFound();
  const item = sampleResults(area).find(r => r.id === id);
  if (!item) notFound();
  const tab = resultsTab(area);
  return <Room area={area} tab={tab} base="/preview" switchable sample family={area === 'parent' ? '/preview/family' : undefined}>
    <ResultDetail item={item} back={`/preview/${area}/${tab.id}`}/>
  </Room>;
}
