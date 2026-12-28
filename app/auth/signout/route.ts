import {NextResponse, type NextRequest} from 'next/server';
import {config} from '@/lib/config';
import {createClient} from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  if (request.headers.get('origin') !== request.nextUrl.origin)
    return NextResponse.json({error: '허용되지 않은 요청이에요.'}, {status: 403});
  if (config) await (await createClient(config)).auth.signOut({scope: 'local'});
  return NextResponse.redirect(new URL('/login', request.url), 303);
}
