import {redirect} from 'next/navigation';
import Card from '@/components/Card';
import InstallGuide from '@/components/InstallGuide';
import {config} from '@/lib/config';
import {getSession} from '@/lib/session';
import LoginForm from './LoginForm';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  if ((await getSession()).state === 'ready') redirect('/');
  return <Card title="EnM 로그인">
    <p>학생과 학부모는 각자 본인의 계정으로 로그인해 주세요.</p>
    <LoginForm config={config}/>
    <InstallGuide/>
  </Card>;
}
