import {createServerClient} from '@supabase/ssr';
import {NextResponse, type NextRequest} from 'next/server';
import {config as backend} from './lib/config';

/** 로그인 쿠키 갱신만 한다. 권한 확인은 각 화면에서 lib/session.ts로 한다. */
export async function proxy(request: NextRequest) {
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
    await client.auth.getClaims();
  }
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export const config = {matcher: ['/((?!_next/static|_next/image|sw\\.js|.*\\.(?:webmanifest|png)$).*)']};
