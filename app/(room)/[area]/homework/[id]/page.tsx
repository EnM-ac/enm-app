import {notFound, redirect} from 'next/navigation';
import {HomeworkDetail, SolveCard} from '@/components/Homework';
import HomeworkForm from '@/components/HomeworkForm';
import Room from '@/components/Room';
import Solve from '@/components/Solve';
import {canOpen, isArea, tabOf, withQuery} from '@/lib/access';
import {config} from '@/lib/config';
import {loadGrades} from '@/lib/grades-load';
import {loadTask} from '@/lib/homework-load';
import {loadLogo} from '@/lib/logo-load';
import {getSession} from '@/lib/session';
import {solves, stageOf} from '@/lib/stage';

export const dynamic = 'force-dynamic';

export default async function HomeworkPage({params, searchParams}: {
  params: Promise<{area: string; id: string}>; searchParams: Promise<{view?: string | string[]}>;
}) {
  const {area, id} = await params;
  const tab = tabOf(area, 'homework');
  if (!isArea(area) || !tab || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) notFound();
  const session = await getSession();
  if (session.state !== 'ready' || !canOpen(area, session.role)) redirect('/');
  // 관리자는 학생 화면 틀만 본다. 숙제는 학생 코드로 들어온 기기에서만 열린다.
  if (session.role !== 'student') notFound();
  const query = (await searchParams).view === 'schedule' ? 'view=schedule' : '';
  const [items, grades] = await Promise.all([loadTask(id), loadGrades()]);
  if (items && !items.length) notFound();
  const stage = stageOf(grades[0]?.grade), base = `/${area}/homework`, now = Date.now();
  if (items && solves(stage, items[0])) return <Room area={area} tab={tab} switchable={false} focus>
    <Solve key={items[0].revision} item={items[0]} config={config} stage={stage} close={withQuery(base, query)}><SolveCard item={items[0]} now={now}/></Solve>
  </Room>;
  return <Room area={area} tab={tab} logo={await loadLogo()} switchable={false}>
    {items ? <HomeworkDetail item={items[0]} base={base} now={now} query={query}>
      <HomeworkForm key={items[0].revision} item={items[0]} config={config}/>
    </HomeworkDetail> : <p role="alert" className="error">숙제를 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p>}
  </Room>;
}
