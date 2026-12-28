import {notFound} from 'next/navigation';
import {HomeworkList} from '@/components/Homework';
import {NoticeList} from '@/components/Notices';
import Room from '@/components/Room';
import {isArea, tabOf} from '@/lib/access';
import {sampleHomework, sampleNotices} from '@/lib/sample';

export const dynamic = 'force-dynamic';

/** PR 검수용 메뉴 틀. 백엔드를 부르지 않으며 운영 배포에서는 404다. */
export default async function PreviewPage({params}: {params: Promise<{area: string; tab: string}>}) {
  const {area, tab: id} = await params;
  const tab = tabOf(area, id);
  if (process.env.VERCEL_ENV === 'production' || !isArea(area) || !tab) notFound();
  return <Room area={area} tab={tab} base="/preview" switchable sample
    family={area === 'parent' ? '/preview/family' : undefined}>
    {id === 'notices' ? <NoticeList items={sampleNotices(area)} base={`/preview/${area}/notices`}/>
      : id === 'homework' ? <HomeworkList items={sampleHomework} base={`/preview/${area}/homework`}/> : undefined}
  </Room>;
}
