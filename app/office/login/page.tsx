import {redirect} from 'next/navigation';
import {getSession} from '@/lib/session';
import {config} from '@/lib/config';
import Card from '@/components/Card';
import OfficeLoginForm from './OfficeLoginForm';
import {officeLoginDestination} from '@/lib/office/policy';
import InstallGuide from '@/components/InstallGuide';

export const dynamic='force-dynamic';
export default async function OfficeLogin(){
  const session=await getSession();
  if(session.state==='ready') redirect(officeLoginDestination(session.role));
  return <Card title="EnM 선생님 로그인">
    <p>등록한 강사 계정으로 로그인해 주세요.</p>
    <OfficeLoginForm config={config}/>
    <InstallGuide/>
    <a href="/login" className="plain">학생·학부모 로그인</a>
  </Card>;
}
