import {sameOfficeOrigin} from '@/lib/office/origin';
import {NextRequest,NextResponse} from 'next/server';
import {loadOffice,officeClient,OfficeError} from '@/lib/office/server';
import {rpcFor,canVisit} from '@/lib/office/policy';

const reply=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'private, no-store'}});
const fail=(error:unknown)=>error instanceof OfficeError ? reply({error:error.message},error.status) :
  reply({error:'운영실에 연결할 수 없어요.'},503);
export async function GET(req:NextRequest){
  try{
    const q=req.nextUrl.searchParams;
    const params=Object.fromEntries(['student_id','subject'].filter(k=>q.has(k)).map(k=>[k,q.get(k)!]));
    const data=await loadOffice(params);
    if(!canVisit(data.currentStaff,q.get('tab')??'',params.subject))return reply({error:'접근 권한이 없어요.'},403);
    return reply(data);
  }catch(e){return fail(e);}
}
export async function POST(req:NextRequest){
  if(!sameOfficeOrigin(req)) return reply({error:'허용되지 않은 요청이에요.'},403);
  if(req.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'입력 형식을 확인해 주세요.'},415);
  const max=2100000;
  if(Number(req.headers.get('content-length'))>max)return reply({error:'입력 내용이 너무 길어요.'},413);
  try{
    const raw=await req.text();
    if(raw.length>max)return reply({error:'입력 내용이 너무 길어요.'},413);
    const {action,payload}=JSON.parse(raw)??{};
    const rpc=typeof action==='string' && rpcFor(action);
    if(!rpc || !payload || typeof payload!=='object'||Array.isArray(payload))
      return reply({error:'요청 형식을 확인해 주세요.'},400);
    const call=await officeClient();
    return reply(await call(rpc,action,payload));
  }catch(e){return e instanceof SyntaxError?reply({error:'입력 형식을 확인해 주세요.'},400):fail(e);}
}
