import Card from '@/components/Card';
import Notice from '@/components/Notice';
import {config} from '@/lib/config';
import {getSession} from '@/lib/session';
import JoinForm from './JoinForm';

export const dynamic = 'force-dynamic';

export default async function JoinPage() {
  const session = await getSession();
  if (session.state === 'ready' && session.role !== 'parent' && session.role !== 'unlinked')
    return <Notice title="학부모 계정이 필요해요" body="지금은 다른 계정으로 로그인돼 있어요. 로그아웃한 뒤 초대 링크를 다시 열어 주세요."/>;
  return <Card title="학부모 가입">
    <p>선생님이 보낸 초대 링크로 자녀와 연결해요.</p>
    <JoinForm config={config} signedIn={session.state === 'ready'}/>
  </Card>;
}
