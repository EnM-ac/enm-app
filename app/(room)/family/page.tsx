import Link from 'next/link';
import {redirect} from 'next/navigation';
import AppSetup from '@/components/AppSetup';
import Children from '@/components/Children';
import Notice from '@/components/Notice';
import {config} from '@/lib/config';
import {canOpen} from '@/lib/access';
import type {Child} from '@/lib/family';
import {pushKey} from '@/lib/push-config';
import {getSession} from '@/lib/session';
import {createClient} from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function FamilyPage() {
  const session = await getSession();
  if (!config || session.state !== 'ready' || !canOpen('parent', session.role)) redirect('/?check');
  const {data, error} = await (await createClient(config)).rpc('family', {action: 'children', payload: {}});
  if (error) {
    console.error('자녀 목록 확인 실패', error.code);
    return <Notice title="지금은 불러올 수 없어요" body="연결 상태를 확인한 뒤 다시 열어 주세요." retry/>;
  }
  return <div className="room" data-area="parent">
    <header><h1>자녀 관리</h1><Link className="plain back" href="/">돌아가기</Link></header>
    <main>
      <AppSetup parent pushKey={pushKey()} config={config} full/>
      <Children items={data as Child[]} config={config}/>
      <Link className="plain" href="/privacy">개인정보 처리방침</Link>
    </main>
  </div>;
}
