import Link from 'next/link';
import {redirect} from 'next/navigation';
import Card from '@/components/Card';
import OpenOutside from '@/components/OpenOutside';
import {app} from '@/lib/app';
import {config} from '@/lib/config';
import {getSession} from '@/lib/session';
import LoginForm from './LoginForm';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  if ((await getSession()).state === 'ready') redirect('/');
  return <Card title={app ? 'EnM 학부모 로그인' : 'EnM 로그인'}>
    <OpenOutside/>
    {!app && <Link className="button" href="/start">학생 코드로 시작하기</Link>}
    <p>학부모는 이메일로 로그인해 주세요. 처음이라면 선생님이 보낸 초대 링크로 가입해요.</p>
    <LoginForm config={config}/>
    <Link className="plain" href="/privacy">개인정보 처리방침</Link>
  </Card>;
}
