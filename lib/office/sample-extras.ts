import type {OfficeData} from './model';
import type {Assignment} from './homework';
import type {Report} from './reports';
import type {Notice} from './notices';

export function sampleExtras(courses:OfficeData['enrollments'],today:string) {
  const assignments:Assignment[]=courses.map((e,i)=>({
    id:'task'+e.id,enrollment_id:e.id,kind:i%2?'choice':'photo',title:e.subject==='english'?(i%2?'문장 구조 연습':'관계대명사 복습'):(i%2?'연립방정식 적용':'일차함수의 그래프'),
    instructions:'교재의 지정된 문제를 풀어 주세요.',due_at:today+'T13:00:00Z',created_at:today+'T00:00:00Z',
    problems:[1,2,3],submitted_at:i%2?null:today+'T03:00:00Z',solution:'',answers:{},photo_count:i%2?0:1,graded_at:null,wrong:[],feedback:'',revision:1,
  }));
  for(const [i,e] of courses.entries())if(i%2){
    assignments.push({...assignments[i], id:'review'+e.id,title:'지난 시간 복습',submitted_at:today+'T04:00:00Z',
      kind:'mixed',items:[{no:1,type:'choice',points:1},{no:2,type:'choice',points:1},{no:3,type:'short',points:2}],
      answers:{1:'2',2:'4',3:e.subject==='english'?' WENT ':'12'}});
  }
  const guardians=courses.slice(0,1).map(e=>({id:'link',student_id:e.student_id,label:'보호자 1'}));
  const reports:Report[]=courses.map(e=>({id:'report'+e.id,student_id:e.student_id,subject:e.subject,period:'week',
    period_start:new Date(Date.parse(today)-6*86400000).toISOString().slice(0,10),period_end:today,teacher_note:'',published_at:null,revision:1}));
  const notices:Notice[]=[];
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
    case 'unlink': d.guardians=d.guardians.filter(g=>g.id!==p.id);return {ok:true};
    case 'compare': {
      const task=d.assignments.find(t=>t.id===p.id);
      if(!task || !task.id.startsWith('review'))throw new Error('대조할 제출 답안이 없어요.');
      const english=d.enrollments.find(e=>e.id===task.enrollment_id)?.subject==='english';
      const expected:Record<number,string[]>= {1:['2'],2:['3'],3:english?['went','had gone']:['12']};
      return {wrong:task.problems.filter(n=>!expected[n]?.includes(task.answers[n]?.trim().toLowerCase()))};
    }
    case 'grade': {
      const task=d.assignments.find(t=>t.id===p.id)!;
      Object.assign(task,{wrong:p.wrong,feedback:p.feedback,graded_at:now,revision:task.revision+1});
      return {ok:true};
    }
    case 'note': {
      const report=d.reports.find(t=>t.id===p.id)!;
      report.teacher_note=p.teacher_note;report.revision++;return {ok:true};
    }
    case 'publish': {
      const count=new Set(d.enrollments.filter(e=>e.status==='active'&&d.students.some(s=>s.id===e.student_id&&s.status==='active')&&(!p.subject||e.subject===p.subject)&&
        (p.target!=='class'||p.class_name===e.class_name)&&(p.target!=='student'||p.student_id===e.student_id)).map(e=>e.student_id)).size;
      if(!count)throw new Error('받을 학생이 없어요.');
      d.notices.unshift({id,title:p.title,body:p.body,subject:p.subject,published_at:now,count});return {count};
    }
  }
}
