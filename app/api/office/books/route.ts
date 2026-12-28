import {sameOfficeOrigin} from '@/lib/office/origin';
import {NextRequest,NextResponse} from 'next/server';
import {config} from '@/lib/config';
import {createClient} from '@/lib/supabase/server';
import {bookId,bookPath,bucket,managesBooks,recipients,storedPdf,validSize,type Book} from '@/lib/office/ops/books';

const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'};
const reply=(value:unknown,status=200)=>NextResponse.json(value,{headers,status});
const problem=(error:string,status=400)=>reply({error},status);
const unavailable=()=>problem('교재실 연결을 확인하고 목록을 새로고침해 주세요.',503);

async function handle(req:NextRequest,write:boolean) {
  if (!config) return unavailable();
  if (write && !sameOfficeOrigin(req)) return problem('요청 출처를 확인해 주세요.',403);
  if (write && req.headers.get('content-type')?.split(';')[0]!=='application/json') return problem('요청 형식을 확인해 주세요.',415);
  try {
    const client=await createClient(config);
    const {data:{user},error}=await client.auth.getUser();
    if (error || !user?.email_confirmed_at) return problem('로그인이 필요해요.',401);
    const role=await client.rpc('portals',{action:'role',payload:{}});
    if (role.error || !managesBooks(role.data?.role)) return problem('관리자 전용 교재실이에요.',403);
    const storage=client.storage.from(bucket);
    const rpc=(action:string,payload:Record<string,unknown>={})=>client.rpc('lectures',{action,payload});
    if (!write) {
      const id=req.nextUrl.searchParams.get('id');
      if (id===null) {
        const list=await rpc('list');
        if (list.error || !Array.isArray(list.data)) return unavailable();
        return reply(list.data.filter((b:Book)=>validSize(b.pdf_size)).map((b:Book)=>({
          id:b.id,title:b.title,description:b.description,subject:b.subject,state:b.state,
          revision:b.revision,pdf_size:b.pdf_size,published:b.published,
        })));
      }
      if (!bookId(id)) return problem('잘못된 교재 번호예요.');
      const media=await rpc('media',{id});
      const path=bookPath(media.data?.prefix,id);
      if (media.error || !path || !validSize(media.data?.pdf_size)) return problem('열람 가능한 교재가 없어요.',404);
      const signed=await storage.createSignedUrl(path,60);
      if (signed.error || !signed.data?.signedUrl) return unavailable();
      return NextResponse.redirect(signed.data.signedUrl,{headers,status:307});
    }
    if (Number(req.headers.get('content-length'))>16000) return problem('입력이 너무 길어요.',413);
    const raw=await req.text();
    if (raw.length>16000) return problem('입력이 너무 길어요.',413);
    const p=JSON.parse(raw);
    if (p?.action==='begin') {
      if (!validSize(p.pdf_size) || !['english','math'].includes(p.subject) ||
          typeof p.title!=='string'||!p.title.trim()||p.title.length>120||
          typeof p.description!=='string'||p.description.length>3000) return problem('과목, 제목과 PDF 크기를 확인해 주세요.');
      const ticket=await rpc('begin',{title:p.title.trim(),description:p.description,subject:p.subject,pdf_size:p.pdf_size});
      const path=bookPath(ticket.data?.prefix,ticket.data?.id);
      if (ticket.error || !path || ticket.data.prefix!==user.id+'/'+ticket.data.id) return unavailable();
      return reply({id:ticket.data.id,revision:ticket.data.revision,path});
    }
    if (!bookId(p?.id)||!Number.isInteger(p.revision)||p.revision<1) return problem('교재 번호와 버전을 확인해 주세요.');
    const {id,revision}=p;
    const path=bookPath(user.id+'/'+id,id);
    if (!path) return problem('저장 위치를 확인해 주세요.');
    if (p.action==='finish') {
      if (!recipients(p.enrollment_ids)) return problem('공유할 수강생을 확인해 주세요.');
      const file=await storage.download(path,{}, {cache:'no-store'}).asStream();
      if (file.error || !file.data || !await storedPdf(file.data)) return problem('업로드한 PDF 형식을 확인해 주세요.');
      // The existing RPC also checks the stored size, MIME type and uploader.
      const saved=await rpc('finish',{id,revision,enrollment_ids:p.enrollment_ids});
      return saved.error ? problem('교재를 저장하지 못했어요. 목록을 확인해 주세요.',409) : reply({ok:true});
    }
    if (p.action==='discard') {
      // The original revision prevents a lost finish response from deleting a ready book.
      const list=await rpc('list');
      if (list.error || !Array.isArray(list.data)) return unavailable();
      const row=list.data.find((b:Book)=>b.id===id);
      const staff=await client.from('staff').select('id').eq('email',user.email?.toLowerCase()||'').eq('active',true).maybeSingle();
      if (!staff.data || !row || row.author_id!==staff.data.id || row.state!=='uploading'||row.revision!==revision)
        return problem('이미 처리됐거나 정리할 수 없는 교재예요.',409);
      const media=await rpc('remove',{id,revision});
      if (media.error || bookPath(media.data?.prefix,id)!==path) return unavailable();
      if ((await storage.remove([path])).error || (await rpc('purge',{id})).error) return unavailable();
      return reply({ok:true});
    }
    return problem('지원하지 않는 교재 요청이에요.');
  } catch(e) {
    return e instanceof SyntaxError ? problem('요청 형식을 확인해 주세요.') : unavailable();
  }
}
export const GET=(req:NextRequest)=>handle(req,false);
export const POST=(req:NextRequest)=>handle(req,true);
