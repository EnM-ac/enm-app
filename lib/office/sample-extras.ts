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
  // 학생 앱의 답 입력형 숙제는 제출 즉시 채점된다. 사진 제출은 채점 대기에 남긴다.
  const previous = new Date(Date.parse(today+'T00:00:00Z')-86_400_000).toISOString().slice(0,10);
  for(const [i,e] of courses.entries()){
    const late = i%2 === 1;
    const submitted = previous + (late ? 'T12:05:00Z' : 'T11:55:00Z');
    assignments.push({...assignments[i],id:'review'+e.id,title:'지난 시간 복습',
      created_at:previous+'T00:00:00Z',due_at:previous+'T12:00:00Z',submitted_at:submitted,
      kind:'mixed',items:[{no:1,type:'choice',points:1},{no:2,type:'choice',points:1},{no:3,type:'short',points:2}],
      answers:{1:'2',2:late?'4':'3',3:e.subject==='english'?' WENT ':'12'},photo_count:0,
      graded_at:submitted,wrong:late?[2]:[],feedback:late?'':'세 문제 모두 잘 풀었어요.',revision:2});
  }
  const guardians=courses.slice(0,1).map(e=>({id:'link',student_id:e.student_id,label:'보호자 1',consented:true,login_ready:true}));
  const reports = sampleReports(courses,today);
  const notices:Notice[]=[];
  return {assignments,guardians,reports,notices};
}

// K8과 같이 같은 기간에는 학생당 한 건만 만든다.
export function sampleReports(courses: Pick<OfficeData['enrollments'][number], 'student_id' | 'subject'>[], today: string) {
  const grouped = new Map<string, Set<'english' | 'math'>>();
  for (const {student_id, subject} of courses) {
    const subjects = grouped.get(student_id) ?? new Set<'english' | 'math'>();
    subjects.add(subject);
    grouped.set(student_id, subjects);
  }
  const day = new Date(today + 'T00:00:00Z');
  const sunday = day.getTime() - (day.getUTCDay() || 7) * 86400000;
  const monthEnd = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), 0);
  const date = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const reports: Report[] = [];
  for (const [student_id, subjects] of grouped) {
    for (const period of ['week', 'month'] as const) {
      const end = date(period === 'week' ? sunday : monthEnd);
      const scale = period === 'week' ? 1 : 4;
      reports.push({
        id: 'report-' + student_id + '-' + period, student_id, subject: subjects.size === 1 ? [...subjects][0] : null,
        period, period_start: period === 'week' ? date(sunday - 6 * 86400000) : end.slice(0, 8) + '01', period_end: end,
        published_at: end + 'T13:30:00Z', revision: 1, teacher_note: '',
        subjects: Object.fromEntries([...subjects].map(subject => [subject, {
          assigned: 5 * scale, submitted: 4 * scale, graded: 3 * scale, late: scale,
          questions: 20 * scale, correct: (subject === 'math' ? 15 : 18) * scale, earned: 8 * scale, total: 10 * scale,
        }])),
      });
    }
  }
  return reports;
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
    case 'student.delete': {
      const own=new Set(d.enrollments.filter(e=>e.student_id===p.student_id).map(e=>e.id));
      if(d.sessions.some(s=>s.student_id===p.student_id)||d.assignments.some(a=>own.has(a.enrollment_id))||
        d.money_entries.some(m=>m.student_id===p.student_id)||d.cs_tickets.some(t=>t.student_id===p.student_id))
        throw new Error('수업, 숙제, 수납, 상담 같은 기록이 있는 학생은 삭제할 수 없어요. 정보 수정에서 수강 상태를 종료로 바꿔 주세요.');
      d.students=d.students.filter(s=>s.id!==p.student_id);
      d.enrollments=d.enrollments.filter(e=>!own.has(e.id));
      d.guardians=d.guardians.filter(g=>g.student_id!==p.student_id);
      return {ok:true};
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
