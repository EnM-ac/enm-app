import {notFound} from 'next/navigation';
import {HomeworkDetail} from '@/components/Homework';
import HomeworkForm from '@/components/HomeworkForm';
import Room from '@/components/Room';
import {isArea, tabOf} from '@/lib/access';
import {sampleView} from '@/lib/sample';

export const dynamic = 'force-dynamic';

export default async function PreviewHomework({params, searchParams}: {
  params: Promise<{area: string; id: string}>; searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const {area, id} = await params;
  const tab = tabOf(area, 'homework');
  if (process.env.VERCEL_ENV === 'production' || !isArea(area) || !tab) notFound();
  const search = await searchParams, {query, homework} = sampleView(search);
  const now = Date.now(), back = [query, search.view === 'schedule' && 'view=schedule'].filter(Boolean).join('&');
  const item = homework(now).find(h => h.id === id);
  if (!item) notFound();
  return <Room area={area} tab={tab} base="/preview" switchable sample>
    <HomeworkDetail item={item} base={`/preview/${area}/homework`} now={now} query={back}><HomeworkForm item={item} config={null}/></HomeworkDetail>
  </Room>;
}
