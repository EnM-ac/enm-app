import {redirect} from 'next/navigation';
import Notice from '@/components/Notice';
import {homeFor} from '@/lib/access';
import {app, sites} from '@/lib/app';
import {getSession} from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const session = await getSession();
  if (session.state === 'signed-out') redirect(app === 'student' ? '/start' : '/login');
  if (session.state === 'error')
    return <Notice title="지금은 불러올 수 없어요" body="연결 상태를 확인한 뒤 다시 열어 주세요." retry/>;
  if (['owner','teacher','english_lead','ops'].includes(session.role)) {
    // 나눈 앱에서 운영실로 바로 보내면 이 주소의 로그인을 끝낼 방법이 없다.
    if (app === 'student' || app === 'parent')
      return <Notice title="선생님 계정이에요" body="이 앱은 학생과 학부모만 쓸 수 있어요. 다른 계정으로 보려면 로그아웃해 주세요." link={{href: sites.office + '/office', label: '운영실 열기'}}/>;
    redirect('/office');
  }
  const home = homeFor(session.role);
  if (home) redirect(home);
  return <Notice title="연결을 기다리고 있어요" body="아직 자녀와 연결되지 않은 계정이에요. 선생님이 보낸 초대 링크를 이 브라우저에서 다시 열어 주세요."/>;
}
