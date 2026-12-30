import type {NextRequest} from 'next/server';
import {isLogo} from '@/lib/logo';
import manifest from '@/lib/manifest';

/** 설치 정보. 화면이 ?logo=math처럼 과목을 붙여 부르면 그 과목의 아이콘을 준다. */
export function GET(request: NextRequest) {
  const logo = request.nextUrl.searchParams.get('logo');
  return Response.json(manifest(isLogo(logo) ? logo : undefined), {headers: {'Content-Type': 'application/manifest+json'}});
}
