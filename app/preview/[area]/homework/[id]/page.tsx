import {notFound} from 'next/navigation';
import {HomeworkDetail} from '@/components/Homework';
import HomeworkForm from '@/components/HomeworkForm';
import Room from '@/components/Room';
import {isArea, tabOf} from '@/lib/access';
import {sampleHomework} from '@/lib/sample';

export const dynamic = 'force-dynamic';

export default async function PreviewHomework({params}: {params: Promise<{area: string; id: string}>}) {
  const {area, id} = await params;
  const tab = tabOf(area, 'homework');
  if (process.env.VERCEL_ENV === 'production' || !isArea(area) || !tab) notFound();
  const item = sampleHomework.find(h => h.id === id);
  if (!item) notFound();
  return <Room area={area} tab={tab} base="/preview" switchable sample>
    <HomeworkDetail item={item} base={`/preview/${area}/homework`}><HomeworkForm item={item} config={null}/></HomeworkDetail>
  </Room>;
}
