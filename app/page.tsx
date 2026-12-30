import {redirect} from 'next/navigation';
import Notice from '@/components/Notice';
import {homeFor} from '@/lib/access';
import {getSession} from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const session = await getSession();
  if (session.state === 'signed-out') redirect('/login');
  if (session.state === 'error')
    return <Notice title="지금은 불러올 수 없어요" body="연결 상태를 확인한 뒤 다시 열어 주세요." retry/>;
  if (['teacher','english_lead','ops'].includes(session.role)) redirect('/office');
  const home = homeFor(session.role);
  if (home) redirect(home);
  if (session.role === 'unlinked')
    return <Notice title="연결을 기다리고 있어요" body="아직 자녀와 연결되지 않은 계정이에요. 선생님이 보낸 초대 링크를 이 브라우저에서 다시 열어 주세요."/>;
  return <Notice title="계정을 확인해 주세요" body="학생·학부모 계정으로 로그인해 주세요. 선생님은 운영 앱을 이용해 주세요."/>;
}
