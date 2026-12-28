import 'server-only';
import {config} from '@/lib/config';
import {createClient} from '@/lib/supabase/server';
import {isAdmin, type OfficeData} from './model';

export class OfficeError extends Error {
  constructor(message:string,readonly status:number) { super(message); }
}
export async function officeClient(){
  if(!config) throw new OfficeError('로그인 연결을 확인해 주세요.',503);
  const client=await createClient(config);
  const {data:{user},error}=await client.auth.getUser();
  if(error||!user?.email_confirmed_at) throw new OfficeError('다시 로그인해 주세요.',401);
  return async (rpc:string,action:string,payload:Record<string,unknown>={})=>{
    const {data,error}=await client.rpc(rpc,{action,payload});
    if(error){
      if(error.code==='42501') throw new OfficeError('담당 과목과 접근 권한을 확인해 주세요.',403);
      if(error.code==='P0001' && /^[가-힣0-9]/.test(error.message) && error.message.length<=160)
        throw new OfficeError(error.message,409);
      if(error.code==='23505') throw new OfficeError('이미 등록한 코드나 계정이에요.',409);
      if(error.code==='PGRST202'||error.code==='42883'||error.code==='42P01')
        throw new OfficeError('운영실 데이터 연결을 준비하고 있어요. 관리자에게 문의해 주세요.',503);
      throw new OfficeError('처리하지 못했어요. 입력값과 연결 상태를 확인해 주세요.',400);
    }
    return data;
  };
}
export async function loadOffice(params:Record<string,string>={}):Promise<OfficeData>{
  const call=await officeClient();
  const core=await call('office_core','load',params) as OfficeData;
  const [assignments,guardians,reports,notices]=await Promise.all([
    call('office_homework','list'),
    isAdmin(core.currentStaff)?call('office_students','guardians'):[],
    call('office_reports','list'),
    call('office_notices','list'),
  ]);
  return {...core,assignments,guardians,reports,notices};
}
