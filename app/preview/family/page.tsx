import {notFound} from 'next/navigation';
import Children from '@/components/Children';

export const dynamic = 'force-dynamic';

/** PR 검수용 견본. 백엔드를 부르지 않으며 운영 배포에서는 404다. */
export default function PreviewFamily() {
  if (process.env.VERCEL_ENV === 'production') notFound();
  return <div className="room" data-area="parent">
    <header><strong>자녀 관리</strong></header>
    <p className="sample">화면 확인용 견본이에요. 코드와 이름은 가짜이고 저장되지 않아요.</p>
    <main><Children config={null} items={[
      {id: '1', code: 'S01', class_name: 'A반', nickname: '초록별', consented: true, login_code: '0000000000'},
      {id: '2', code: 'S02', class_name: 'B반', nickname: '', consented: true, login_code: null},
      {id: '3', code: 'S03', class_name: 'B반', nickname: '', consented: false, login_code: null},
    ]}/></main>
  </div>;
}
