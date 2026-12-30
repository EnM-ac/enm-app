import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import Link from 'next/link';
import {HomeworkBoard} from '@/components/Homework';
import {HomeworkHead} from '@/components/HomeworkLists';
import {NoticeList} from '@/components/Notices';
import {ReportBoard} from '@/components/Reports';
import {ResultList} from '@/components/Results';
import Room from '@/components/Room';
import {StatusBoard} from '@/components/Status';
import {isArea, tabOf, withQuery} from '@/lib/access';
import {logoMetadata, logoOf} from '@/lib/logo';
import {sampleNotices, sampleReports, sampleResults, sampleStatus, sampleView, sampleYoungReports} from '@/lib/sample';
import {stageOf} from '@/lib/stage';
import {pickChild} from '@/lib/status';

export const dynamic = 'force-dynamic';

export async function generateMetadata({searchParams}: {searchParams: Promise<Record<string, unknown>>}): Promise<Metadata> {
  return logoMetadata(logoOf([(await searchParams).subject]));
}

/** PR 검수용 메뉴 틀. 백엔드를 부르지 않으며 운영 배포에서는 404다. ?due=soon|late|both로 숙제 상태를, ?grade=초3으로 학년을, ?subject=math|english로 로고를 고른다. */
export default async function PreviewPage({params, searchParams}: {
  params: Promise<{area: string; tab: string}>; searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const {area, tab: id} = await params;
  const tab = tabOf(area, id);
  if (process.env.VERCEL_ENV === 'production' || !isArea(area) || !tab) notFound();
  const search = await searchParams, {child, view} = search;
  const now = Date.now(), {due, stage, query, homework} = sampleView(search);
  // 학년을 고르면 초등 자녀의 견본 리포트를 연다. 모양은 고른 학년을 따른다.
  const reports = search.grade === undefined ? sampleReports : sampleYoungReports;
  const listing = id === 'homework' && view !== 'schedule';
  const status = sampleStatus(now, due);
  return <Room area={area} tab={tab} base="/preview" switchable sample logo={logoOf([search.subject])}
    family={area === 'parent' ? '/preview/family' : undefined}
    title={listing ? <HomeworkHead items={homework(now)} now={now} stage={stage}/> : undefined}>
    {id === 'notices' ? <NoticeList items={sampleNotices(area)} base={`/preview/${area}/notices`}/>
      : id === 'homework' ? <><HomeworkBoard items={homework(now)} base={`/preview/${area}/homework`} now={now} stage={stage} view={view} query={query}/>
        {listing && <nav aria-label="견본 학년" className="switch children">{['초2', '초5', '중2', '고1'].map(grade =>
          <Link key={grade} href={withQuery(`/preview/${area}/homework`, due === 'calm' ? '' : `due=${due}`, `grade=${encodeURIComponent(grade)}`)}
            aria-current={stageOf(grade) === stage ? 'true' : undefined}>{grade}</Link>)}</nav>}</>
      : id === 'results' ? <ResultList items={sampleResults(area, now)} base={`/preview/${area}/results`}/>
      : id === 'status' ? <StatusBoard items={status} current={pickChild(status, child)!} now={now} query={query}
        base={`/preview/${area}/status`} results={`/preview/${area}/results`}/>
      : id === 'reports' ? <ReportBoard items={reports} current={pickChild(reports, child)!}
        base={`/preview/${area}/reports`} results={`/preview/${area}/results`} stage={stage} query={query}/> : undefined}
  </Room>;
}
