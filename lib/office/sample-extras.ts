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
  const guardians:OfficeData['guardians']=[];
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
  }
}
