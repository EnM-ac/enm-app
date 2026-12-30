import {notFound} from 'next/navigation';
import {HomeworkDetail} from '@/components/Homework';
import HomeworkForm from '@/components/HomeworkForm';
import Room from '@/components/Room';
import {isArea, tabOf} from '@/lib/access';
import {sampleDue, sampleHomework} from '@/lib/sample';

export const dynamic = 'force-dynamic';

export default async function PreviewHomework({params, searchParams}: {
  params: Promise<{area: string; id: string}>; searchParams: Promise<{due?: string | string[]; view?: string | string[]}>;
}) {
  const {area, id} = await params;
  const tab = tabOf(area, 'homework');
  if (process.env.VERCEL_ENV === 'production' || !isArea(area) || !tab) notFound();
  const {due: chosen, view} = await searchParams;
  const now = Date.now(), due = sampleDue(chosen);
  const item = sampleHomework(now, due).find(h => h.id === id);
  if (!item) notFound();
  return <Room area={area} tab={tab} base="/preview" switchable sample>
    <HomeworkDetail item={item} base={`/preview/${area}/homework`} now={now} 
      query={[due !== 'calm' && `due=${due}`, view === 'schedule' && 'view=schedule'].filter(Boolean).join('&')}><HomeworkForm item={item} config={null}/></HomeworkDetail>
  </Room>;
}
