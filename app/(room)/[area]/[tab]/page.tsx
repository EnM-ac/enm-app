import {notFound, redirect} from 'next/navigation';
import AppSetup from '@/components/AppSetup';
import {HomeworkBoard} from '@/components/Homework';
import {HomeworkHead} from '@/components/HomeworkLists';
import {NoticeList} from '@/components/Notices';
import {ReportBoard} from '@/components/Reports';
import {ResultList} from '@/components/Results';
import Room from '@/components/Room';
import {StatusBoard} from '@/components/Status';
import {canOpen, isArea, menu, tabOf} from '@/lib/access';
import {config} from '@/lib/config';
import {loadGrades} from '@/lib/grades-load';
import {loadHomework} from '@/lib/homework-load';
import {loadNotices} from '@/lib/notices';
import {pushKey} from '@/lib/push-config';
import {loadReports} from '@/lib/reports-load';
import {loadResults} from '@/lib/results-load';
import {loadLogo} from '@/lib/logo-load';
import {getSession} from '@/lib/session';
import {stageOf} from '@/lib/stage';
import {pickChild} from '@/lib/status';
import {loadStatus} from '@/lib/status-load';

export const dynamic = 'force-dynamic';

export default async function RoomPage({params, searchParams}: {
  params: Promise<{area: string; tab: string}>; searchParams: Promise<{child?: string | string[]; view?: string | string[]}>;
}) {
  const {area, tab: id} = await params;
  const tab = tabOf(area, id);
  if (!isArea(area) || !tab) notFound();
  const session = await getSession();
  // 로그인 전, 확인 실패, 다른 역할이면 첫 화면이 알맞은 안내로 보낸다.
  if (session.state !== 'ready' || !canOpen(area, session.role)) redirect('/');
  const notices = id === 'notices' ? await loadNotices() : undefined;
  // 학년은 화면 모양만 고른다. 읽지 못하면 중학생 화면이다.
  const [homework, reports, grades] = await Promise.all([id === 'homework' ? loadHomework() : undefined, id === 'reports' ? loadReports() : undefined,
    id === 'homework' || id === 'reports' ? loadGrades() : []]);
  const results = id === 'results' ? await loadResults() : undefined;
  const status = id === 'status' ? await loadStatus() : undefined;
  const {child: chosen, view} = await searchParams;
  const child = status ? pickChild(status, chosen) : undefined;
  const reader = reports ? pickChild(reports, chosen) : undefined;
  // 학부모는 지금 보는 자녀의 학년을, 학생은 본인 학년을 쓴다.
  const stage = stageOf(reader ? grades.find(g => g.id === reader.id)?.grade : grades[0]?.grade);
  const now = Date.now();
  // 역할마다 첫 메뉴에서만 설치와 알림을 안내한다.
  const setup = config && session.role === area && id === menu[area][0].id
    && <AppSetup parent={area === 'parent'} pushKey={pushKey()} config={config}/>;
  return <Room area={area} tab={tab} logo={await loadLogo()} switchable={session.role === 'owner'}
    family={session.role === 'parent' ? '/family' : undefined} setup={setup}
    title={homework?.length && view !== 'schedule' ? <HomeworkHead items={homework} now={now} stage={stage}/> : undefined}>
    {notices === null ? <p role="alert" className="error">공지를 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p>
      : homework === null ? <p role="alert" className="error">숙제를 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p>
      : results === null ? <p role="alert" className="error">결과를 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p>
      : status === null ? <p role="alert" className="error">제출 현황을 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p>
      : reports === null ? <p role="alert" className="error">리포트를 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p>
      : notices?.length ? <NoticeList items={notices} base={`/${area}/notices`}/>
      : homework?.length ? <HomeworkBoard items={homework} base={`/${area}/homework`} now={now} stage={stage} view={view}/>
      : results?.length ? <ResultList items={results} base={`/${area}/results`}/>
      : status && child ? <StatusBoard items={status} current={child} base={`/${area}/status`} now={now} results={`/${area}/results`}/>
      : reports && reader ? <ReportBoard items={reports} current={reader} base={`/${area}/reports`} results={`/${area}/results`} stage={stage}/> : undefined}
  </Room>;
}
