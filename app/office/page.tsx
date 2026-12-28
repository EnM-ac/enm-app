import {redirect} from 'next/navigation';
import {loadOffice, OfficeError} from '@/lib/office/server';
import {canVisit} from '@/lib/office/policy';
import Office from '@/components/office/Office';
import Card from '@/components/Card';
import {config} from '@/lib/config';

export const dynamic='force-dynamic';
export default async function OfficePage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  if(!config)redirect('/office/login');
  const query=await searchParams;
  const param=(key:string)=>typeof query[key]==='string'?query[key]:'';
  const initialTab=param('tab'), initialSubject=param('subject');
  try{
    const data=await loadOffice(Object.fromEntries(['subject','student_id'].filter(param).map(k=>[k,param(k)])));
    if(!canVisit(data.currentStaff,initialTab,initialSubject))throw new OfficeError('이 메뉴에 접근할 수 없어요.',403);
    return <Office initial={data} initialTab={initialTab} initialSubject={initialSubject}/>;
  }catch(e){
    if(e instanceof OfficeError&&e.status===401)redirect('/office/login');
    return <Card title="운영실을 열 수 없어요">
      <p>{e instanceof OfficeError?e.message:'연결 상태를 확인하고 다시 시도해 주세요.'}</p>
      <a className="button" href="/office">운영실 다시 열기</a>
      <a href="/">기본 화면</a>
      <form method="post" action="/auth/signout"><button className="plain">로그아웃</button></form>
    </Card>;
  }
}
