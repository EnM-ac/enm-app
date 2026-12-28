import {notFound} from 'next/navigation';
import Office from '@/components/office/Office';
import {sample} from '@/lib/office/sample';
export const metadata={title:'EnM 선생님 운영실 미리보기'};
export const dynamic='force-dynamic';
export default function OfficePreview(){
  if(process.env.VERCEL_ENV==='production'||(process.env.NODE_ENV==='production'&&process.env.VERCEL_ENV!=='preview'))notFound();
  return <Office initial={sample('owner')} preview/>;
}
