import type {OfficeData} from './model';
import type {Assignment} from './homework';

export function sampleExtras(courses:OfficeData['enrollments'],today:string) {
  const assignments:Assignment[]=courses.map((e,i)=>({
    id:'task'+e.id,enrollment_id:e.id,kind:i%2?'choice':'photo',title:e.subject==='english'?(i%2?'문장 구조 연습':'관계대명사 복습'):(i%2?'연립방정식 적용':'일차함수의 그래프'),
    instructions:'교재의 지정된 문제를 풀어 주세요.',due_at:today+'T13:00:00Z',created_at:today+'T00:00:00Z',
    problems:[1,2,3],submitted_at:i%2?null:today+'T03:00:00Z',solution:'',answers:{},photo_count:i%2?0:1,graded_at:null,wrong:[],feedback:'',revision:1,
  }));
  for(const [i,e] of courses.entries())if(i%2){
    assignments.push({...assignments[i], id:'review'+e.id,title:'지난 시간 복습',submitted_at:today+'T04:00:00Z',
      answers:{1:'2',2:'4',3:'1'}});
  }
  const guardians=courses.slice(0,1).map(e=>({id:'link',student_id:e.student_id,label:'보호자 1',consented:true,login_ready:true}));
  const reports:OfficeData['reports']=[];
  const notices:OfficeData['notices']=[];
  return {assignments,guardians,reports,notices};
}

export function editExtra(d:OfficeData,action:string,p:Record<string,any>){
  const id=crypto.randomUUID(),now=new Date().toISOString();
  switch(action){
    case 'assign':
      for(const enrollment_id of p.enrollment_ids)d.assignments.unshift({
        id:crypto.randomUUID(),title:p.title,instructions:p.instructions,enrollment_id,kind:p.kind,problems:p.problems,
        items:p.answer_key?.items.map(({no,type,points}: NonNullable<Assignment['items']>[number])=>({no,type,points})) ?? [],
        due_at:p.due_at,created_at:now,submitted_at:null,solution:'',answers:{},photo_count:0,graded_at:null,wrong:[],feedback:'',revision:1});
      return {count:p.enrollment_ids.length};
    case 'register': {
      const prev=d.students.find(s=>s.id===p.student_id);
      if(d.students.some(s=>s.code===p.code && s!==prev))throw new Error('이미 사용 중인 학생 코드예요.');
      const profile={name:p.name,code:p.code,class_name:p.class_name,grade:p.grade,under_14:p.under_14};
      const student={guardian_name:'',guardian_phone:'',notes:'',created_at:now,created_by:'owner',...prev,...profile,
        updated_at:now,mode:p.mode,status:p.student_status||'active',id:prev?.id??id,revision:(prev?.revision??0)+1};
      d.students=[student,...d.students.filter(s=>s!==prev)];
      for(const e of d.enrollments)if(e.student_id===student.id)Object.assign(e,profile);
      const course=d.enrollments.find(e=>e.id===p.enrollment_id);
      const saved={started_on:now.slice(0,10),created_at:now,created_by:'owner',price_krw:null,billing_unit:'undecided' as const,
        settings_snapshot:{},...course,...profile,id:course?.id??crypto.randomUUID(),student_id:student.id,teacher_id:p.teacher_id,
        subject:p.subject,status:p.status,revision:(course?.revision??0)+1};
      d.enrollments=[saved,...d.enrollments.filter(e=>e!==course)];
      return {student_id:student.id,enrollment_id:saved.id};
    }
    case 'invite': {
      const s=d.students.find(s=>s.id===p.student_id)!;
      return {class_name:s.class_name,code:s.code,token:'f'.repeat(64)};
    }
    case 'reissue': {
      if (!['owner','ops'].includes(d.currentStaff.role) || !d.currentStaff.active ||
        !d.guardians.some(g=>g.student_id===p.student_id && g.consented && g.login_ready) ||
        !d.students.some(s=>s.id===p.student_id && s.status==='active') ||
        !d.enrollments.some(e=>e.student_id===p.student_id && e.status==='active')) {
        throw new Error('수강 상태와 학부모 연결을 확인해 주세요.');
      }
      return {login_code:crypto.randomUUID().slice(0,8).toUpperCase()+'99'};
    }
    case 'unlink': d.guardians=d.guardians.filter(g=>g.id!==p.id);return {ok:true};
  }
}
