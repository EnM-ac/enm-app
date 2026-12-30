import {NextResponse, type NextRequest} from 'next/server';
import {config} from '@/lib/config';
import {createClient} from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  if (request.headers.get('origin') !== request.nextUrl.origin)
    return NextResponse.json({error: '허용되지 않은 요청이에요.'}, {status: 403});
  if (config) await (await createClient(config)).auth.signOut({scope: 'local'});
  // 첫 화면이 앱마다 알맞은 로그인 화면으로 보낸다.
  return NextResponse.redirect(new URL('/', request.url), 303);
}
