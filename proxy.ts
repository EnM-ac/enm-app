import {createServerClient} from '@supabase/ssr';
import {NextResponse, type NextRequest} from 'next/server';
import {app, firstStop, moveTo} from './lib/app';
import {config as backend} from './lib/config';

/** 다른 앱의 화면을 그 앱 주소로 보내고 로그인 쿠키를 갱신한다. 권한 확인은 각 화면에서 lib/session.ts로 한다. */
export async function proxy(request: NextRequest) {
  const {pathname, search} = request.nextUrl;
  if (app && app !== 'office' && pathname.startsWith('/api/office')) return new NextResponse(null, {status: 404});
  const target = moveTo(pathname);
  // 초대 토큰과 학생 코드는 # 뒤에 있어 서버에 오지 않고, 브라우저가 옮겨 간 주소에 그대로 붙인다.
  if (target) return NextResponse.redirect(new URL(target + search, request.url), {headers: {'Cache-Control': 'private, no-store'}});
  let response = NextResponse.next({request});
  if (backend) {
    const client = createServerClient(backend.url, backend.key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(items) {
          items.forEach(({name, value}) => request.cookies.set(name, value));
          response = NextResponse.next({request});
          items.forEach(({name, value, options}) => response.cookies.set(name, value, options));
        },
      },
    });
    const {data} = await client.auth.getClaims();
    // 막힌 화면은 /?check로 돌아오므로 여기서 다시 보내지 않는다.
    const stop = pathname === '/' && !search ? firstStop(data ? data.claims.is_anonymous === true ? 'guest' : 'account'
      : request.cookies.getAll().some(({name}) => name.startsWith('sb-')) ? 'unknown' : 'none') : null;
    if (stop) {
      const refreshed = response.cookies.getAll();
      response = NextResponse.redirect(new URL(stop, request.url));
      refreshed.forEach(cookie => response.cookies.set(cookie));
    }
  }
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export const config = {matcher: ['/((?!_next/static|_next/image|sw\\.js|.*\\.(?:webmanifest|png)$).*)']};
