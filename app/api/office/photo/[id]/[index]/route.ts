import {config} from '@/lib/config';
import {getSession} from '@/lib/session';
import {createClient} from '@/lib/supabase/server';
import {isSubmittedPhoto} from '@/lib/office/homework';

const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'no-referrer',
};
const unavailable = () => new Response(null, {status: 404, headers});

export async function GET(request: Request, context: {params: Promise<{id: string; index: string}>}) {
  const {id, index} = await context.params;
  const revision = Number(new URL(request.url).searchParams.get('revision'));
  if (!config || !/^[0-3]$/.test(index) || !Number.isSafeInteger(revision) || revision < 1 ||
      !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) return unavailable();
  const session = await getSession();
  if (session.state !== 'ready' || !['owner', 'ops', 'english_lead', 'teacher'].includes(session.role)) return unavailable();

  // The RPC resolves an index on this exact submitted revision. The storage
  // request also uses the viewer's own session, subject to study-work RLS.
  const client = await createClient(config);
  const {data, error} = await client.rpc('office_grading', {
    action: 'photo', payload: {id, index: Number(index), revision},
  });
  if (error || !isSubmittedPhoto(data?.path, id)) return unavailable();
  const {data: photo, error: failed} = await client.storage.from('study-work').download(data.path);
  if (failed || !photo || photo.size > 4194304 || !['image/jpeg','image/png','image/webp'].includes(photo.type)) {
    return unavailable();
  }
  return new Response(photo, {headers: {...headers, 'Content-Type': photo.type}});
}
