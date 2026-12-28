import Link from 'next/link';
import {redirect} from 'next/navigation';
import Card from '@/components/Card';
import InstallGuide from '@/components/InstallGuide';
import {config} from '@/lib/config';
import {getSession} from '@/lib/session';
import StartForm from './StartForm';

export const dynamic = 'force-dynamic';

export default async function StartPage() {
  if ((await getSession()).state === 'ready') redirect('/');
  return <Card title="학생 시작하기">
    <p>학부모님이 받은 학생 코드를 넣어 주세요. 이 기기에서는 한 번만 하면 돼요.</p>
    <StartForm config={config}/>
    <Link className="plain" href="/login">학부모 로그인</Link>
    <InstallGuide/>
  </Card>;
}
