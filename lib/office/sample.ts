import type {OfficeData, Subject, Staff} from './model';
import {applyOperation} from './ops/preview';
import {sampleExtras, editExtra} from './sample-extras';

export type Persona='owner'|Subject;
export function sample(persona:Persona):OfficeData {
  const today=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
  const now=new Date().toISOString();
  const staff:Staff[]=[
    {id:'owner',name:'테스트관리자',email:null,role:'owner',active:true,subjects:['english','math'],approval_subject:'math'},
    ...(['english','math'] as const).map(id=>({id,name:id==='english'?'테스트강사1':'테스트강사2',email:null,role:'teacher' as const,subjects:[id],active:true,approval_subject:null})),
  ];
  const currentStaff=staff.find(x=>x.id===persona)!;
  const all:Subject[]=['english','english','math','math'];
  const students=all.flatMap((subject,i)=>{
    if(persona!=='owner'&&persona!==subject)return [];
    return [{id:'student'+i,code:'S0'+(i+1),name:'테스트학생'+(i+1),grade:i%2?'중3':'중2',class_name:subject==='english'?'A반':'B반',
      under_14:!Boolean(i%2),guardian_name:'',guardian_phone:'',notes:'',status:'active' as const,mode:'offline' as const,
      revision:1,created_at:now,updated_at:now,created_by:'owner'}];
  });
  const enrollments=students.map(s=>{
    const subject=all[Number(s.id.slice(-1))];
    return {...s,id:'course'+s.code,student_id:s.id,teacher_id:subject,subject,started_on:today,
      price_krw:null,billing_unit:'month' as const,settings_snapshot:{}};
  });
  const sessions=enrollments.map((e,i)=>{
    const hour=i%2?19:16;
    const starts_at=new Date(today+'T'+hour+':00:00+09:00').toISOString();
    return {id:'lesson'+e.code,enrollment_id:e.id,student_id:e.student_id,teacher_id:e.teacher_id,subject:e.subject,starts_at,
      ends_at:new Date(Date.parse(starts_at)+7200000).toISOString(),status:'scheduled' as const,credit_id:'credit'+i,
      makeup_of_id:null,consumes_credit:false,settings_snapshot:{},attendance_note:'',mode:'offline' as const,
      location:'',revision:1,created_at:now,created_by:'owner'};
  });
  const extras=sampleExtras(enrollments,today);
  if(persona!=='owner')extras.guardians=[];
  return {
    currentStaff,staff:persona==='owner'?staff:[currentStaff],students,enrollments,sessions,lesson_credits:[],
    lesson_journals:[],makeup_followups:[],materials:[],material_versions:[],money_entries:[],billing_invoices:[],
    billing_payment_links:[],cs_tickets:[],cs_notes:[],
    settings_versions:persona==='owner'?[{id:'policy',revision:1,values:{team_name:'EnM',default_session_minutes:120},created_at:now,created_by:'owner'}]:[],
    ...extras,
  };
}

// 미리보기는 탭 메모리에서만 작동한다. 어떤 동작도 공유 백엔드로 전달하지 않는다.
export function editSample(data:OfficeData,action:string,p:Record<string,any>){
  if(action==='staff.save'){
    const staff=data.staff.find(t=>t.id===p.id);
    if(staff) Object.assign(staff,{name:p.name,subjects:[p.subject],active:p.active});
    else data.staff.push({id:crypto.randomUUID(),name:p.name,email:p.email,role:'teacher',subjects:[p.subject],active:p.active,approval_subject:null});
    return {ok:true};
  }
  return editExtra(data,action,p)??applyOperation(data,action,p);
}
