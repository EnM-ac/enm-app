import {notFound} from 'next/navigation';
import {NoticeDetail} from '@/components/Notices';
import Room from '@/components/Room';
import {isArea, tabOf} from '@/lib/access';
import {sampleNotices} from '@/lib/sample';

export const dynamic = 'force-dynamic';

export default async function PreviewNotice({params}: {params: Promise<{area: string; id: string}>}) {
  const {area, id} = await params;
  const tab = tabOf(area, 'notices');
  if (process.env.VERCEL_ENV === 'production' || !isArea(area) || !tab) notFound();
  const item = sampleNotices(area).find(n => n.id === id);
  if (!item) notFound();
  return <Room area={area} tab={tab} base="/preview" switchable sample>
    <NoticeDetail item={item} base={`/preview/${area}/notices`}/>
  </Room>;
}
