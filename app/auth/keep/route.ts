import {DEFAULT_COOKIE_OPTIONS} from '@supabase/ssr';
import {NextResponse, type NextRequest} from 'next/server';

/** 로그인 직후 한 번만 부른다. 받은 로그인 쿠키를 그대로 다시 내려 유지 기간을 지킨다. */
export async function POST(request: NextRequest) {
  if (request.headers.get('origin') !== request.nextUrl.origin)
    return NextResponse.json({error: '허용되지 않은 요청이에요.'}, {status: 403});
  const response = new NextResponse(null, {status: 204});
  for (const {name, value} of request.cookies.getAll())
    if (/^sb-.+-auth-token(\.\d+)?$/.test(name))
      response.cookies.set(name, value, {...DEFAULT_COOKIE_OPTIONS, secure: request.nextUrl.protocol === 'https:'});
  return response;
}
