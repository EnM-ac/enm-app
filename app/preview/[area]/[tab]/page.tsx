import {notFound} from 'next/navigation';
import {HomeworkBoard} from '@/components/Homework';
import {NoticeList} from '@/components/Notices';
import {ReportBoard} from '@/components/Reports';
import {ResultList} from '@/components/Results';
import Room from '@/components/Room';
import {StatusBoard} from '@/components/Status';
import {isArea, tabOf} from '@/lib/access';
import {sampleDue, sampleHomework, sampleNotices, sampleReports, sampleResults, sampleStatus} from '@/lib/sample';
import {pickChild} from '@/lib/status';

export const dynamic = 'force-dynamic';

/** PR 검수용 메뉴 틀. 백엔드를 부르지 않으며 운영 배포에서는 404다. ?due=soon|late|both로 숙제 상태를 고른다. */
export default async function PreviewPage({params, searchParams}: {
  params: Promise<{area: string; tab: string}>; searchParams: Promise<{child?: string | string[]; due?: string | string[]; view?: string | string[]}>;
}) {
  const {area, tab: id} = await params;
  const tab = tabOf(area, id);
  if (process.env.VERCEL_ENV === 'production' || !isArea(area) || !tab) notFound();
  const {child, due: chosen, view} = await searchParams;
  const now = Date.now(), due = sampleDue(chosen), query = due === 'calm' ? '' : `due=${due}`;
  const status = sampleStatus(now, due);
  return <Room area={area} tab={tab} base="/preview" switchable sample
    family={area === 'parent' ? '/preview/family' : undefined}>
    {id === 'notices' ? <NoticeList items={sampleNotices(area)} base={`/preview/${area}/notices`}/>
      : id === 'homework' ? <HomeworkBoard items={sampleHomework(now, due)} base={`/preview/${area}/homework`} now={now} view={view} query={query}/>
      : id === 'results' ? <ResultList items={sampleResults(area, now)} base={`/preview/${area}/results`}/>
      : id === 'status' ? <StatusBoard items={status} current={pickChild(status, child)!} now={now} query={query}
        base={`/preview/${area}/status`} results={`/preview/${area}/results`}/>
      : id === 'reports' ? <ReportBoard items={sampleReports} current={pickChild(sampleReports, child)!}
        base={`/preview/${area}/reports`} results={`/preview/${area}/results`}/> : undefined}
  </Room>;
}
