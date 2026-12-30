import {notFound} from 'next/navigation';
import {HomeworkList} from '@/components/Homework';
import {NoticeList} from '@/components/Notices';
import {ReportBoard} from '@/components/Reports';
import {ResultList} from '@/components/Results';
import Room from '@/components/Room';
import {StatusBoard} from '@/components/Status';
import {isArea, tabOf} from '@/lib/access';
import {sampleHomework, sampleNotices, sampleReports, sampleResults, sampleStatus} from '@/lib/sample';
import {pickChild} from '@/lib/status';

export const dynamic = 'force-dynamic';

/** PR 검수용 메뉴 틀. 백엔드를 부르지 않으며 운영 배포에서는 404다. */
export default async function PreviewPage({params, searchParams}: {
  params: Promise<{area: string; tab: string}>; searchParams: Promise<{child?: string | string[]}>;
}) {
  const {area, tab: id} = await params;
  const tab = tabOf(area, id);
  if (process.env.VERCEL_ENV === 'production' || !isArea(area) || !tab) notFound();
  return <Room area={area} tab={tab} base="/preview" switchable sample
    family={area === 'parent' ? '/preview/family' : undefined}>
    {id === 'notices' ? <NoticeList items={sampleNotices(area)} base={`/preview/${area}/notices`}/>
      : id === 'homework' ? <HomeworkList items={sampleHomework} base={`/preview/${area}/homework`}/>
      : id === 'results' ? <ResultList items={sampleResults(area)} base={`/preview/${area}/results`}/>
      : id === 'status' ? <StatusBoard items={sampleStatus} current={pickChild(sampleStatus, (await searchParams).child)!}
        base={`/preview/${area}/status`} results={`/preview/${area}/results`}/>
      : id === 'reports' ? <ReportBoard items={sampleReports} current={pickChild(sampleReports, (await searchParams).child)!}
        base={`/preview/${area}/reports`} results={`/preview/${area}/results`}/> : undefined}
  </Room>;
}
