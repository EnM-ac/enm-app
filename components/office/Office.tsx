'use client';

import {useEffect, useRef, useState} from 'react';
import {BookOpen,CalendarDays,CheckCheck,ChevronRight,ClipboardCheck,Files,Home,LineChart,LogOut,
  Menu,MessagesSquare,RefreshCw,Settings2,UsersRound,Wallet,ShieldCheck,Megaphone,X,GraduationCap} from 'lucide-react';
import {allowedSubjects,isAdmin,subjects,type OfficeData,type OfficeProps,type Subject} from '@/lib/office/model';
import {adminMenus,canVisit} from '@/lib/office/policy';
import {editSample,sample,type Persona} from '@/lib/office/sample';
import {today,time} from '@/lib/office/ops/actions';
import Logo from '@/components/Logo';
import Operations from './Operations';
import Team from './Team';
import {features} from './Features';
import './office.css';

const tabs=[
  ['home','오늘',Home],['students','학생',UsersRound],['classes','수업',CalendarDays],
  ['homework','숙제',BookOpen],['grading','채점',ClipboardCheck],['reports','리포트',LineChart],
  ['notices','공지',Megaphone],['materials','자료',Files],['payments','수납',Wallet],
  ['cs','고객 문의',MessagesSquare],['settings','운영 기준',Settings2],['staff','강사 권한',ShieldCheck],
] as const;
type Props={initial:OfficeData;preview?:boolean;initialSubject?:string;initialTab?:string};
async function request(options:RequestInit={}){
  const response=await fetch('/api/office',{...options,cache:'no-store'});
  if(response.status===401)window.location.replace('/office/login');
  const result=await response.json();
  if(!response.ok)throw new Error(result.error||'다시 시도해 주세요.');
  return result;
}
function Dashboard({data,subject,open}:{data:OfficeData;subject:Subject;open:(tab:string)=>void}){
  const courses=data.enrollments.filter(e=>e.subject===subject);
  const current=today();
  const sessions=data.sessions.filter(s=>s.subject===subject&&time(s.starts_at).startsWith(current))
    .sort((a,b)=>a.starts_at.localeCompare(b.starts_at));
  const pending=data.assignments.filter(a=>a.submitted_at&&!a.graded_at&&courses.some(e=>e.id===a.enrollment_id));
  const stats=[
    {label:'오늘 수업',value:sessions.length,tab:'classes',icon:CalendarDays},
    {label:'수강 학생',value:courses.filter(e=>e.status==='active').length,tab:'students',icon:GraduationCap},
    ...(features.grading?[{label:'채점 대기',value:pending.length,tab:'grading',icon:CheckCheck}]:[]),
  ];
  const date=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',weekday:'long'}).format(new Date());
  return <div className="stack">
    <div className="statbox" style={{gridTemplateColumns:'repeat('+stats.length+',1fr)'}}>
      {stats.map(({tab,label,value,icon:Icon})=><button key={tab} onClick={()=>open(tab)}>
        <Icon size={20}/><span>{label}</span><strong>{value}</strong>
      </button>)}
    </div>
    <section className="panel stack"><div className="row"><h2>오늘 시간표</h2><span className="help">{date}</span></div>
      {!sessions.length&&<p className="empty-state">오늘은 예정된 {subjects[subject]} 수업이 없어요.</p>}
      {sessions.map(s=>{
        const e=courses.find(e=>e.id===s.enrollment_id);
        return <button className="slot" key={s.id} onClick={()=>open('classes')}>
          <span className="clock">{time(s.starts_at).slice(-5)}<small>{time(s.ends_at).slice(-5)}</small></span>
          <span className="grow"><strong>{e?.code||e?.name||'수업'}　{e?.class_name}</strong>
          <small>{s.mode==='online'?'온라인':'대면'} · {s.makeup_of_id?'보강':'정규 수업'}</small></span>
          <span className="pill">{{scheduled:'예정',completed:'완료',absent:'결석',cancelled:'취소'}[s.status]}</span>
          <ChevronRight size={16}/>
        </button>;
      })}
      <button className="secondary" onClick={()=>open('classes')}>전체 수업 관리<ChevronRight size={16}/></button>
    </section>
    {features.grading&&<section className="panel stack"><div className="row"><h2>채점할 숙제</h2><span className="pill">{pending.length}건</span></div>
      {!pending.length&&<p>채점을 기다리는 제출물이 없어요.</p>}
      {pending.slice(0,3).map(a=><button key={a.id} className="slot" onClick={()=>open('grading')}>
        <ClipboardCheck size={20}/><span className="grow"><strong>{a.title}</strong>
        <small>{courses.find(e=>e.id===a.enrollment_id)?.code} · {time(a.submitted_at!)} 제출</small></span>
        <ChevronRight size={17}/></button>)}
    </section>}
  </div>;
}

export default function Office({initial,preview=false,initialTab,initialSubject}:Props){
  const [data,setData]=useState(initial);
  const staff=data.currentStaff,admin=isAdmin(staff),available=allowedSubjects(staff);
  const options=tabs.filter(([id])=>canVisit(staff,id)&&(!['homework','grading','reports','notices'].includes(id)||!!features[id]));
  const [subject,setSubject]=useState<Subject>(available.find(s=>s===initialSubject)??available[0]);
  const [tab,setTab]=useState<string>(options.find(t=>t[0]===initialTab)?.[0]??'home');
  const [busy,setBusy]=useState(false);
  const [message,notify]=useState('');
  const [error,fail]=useState('');
  const [expanded,expand]=useState(false);
  const lock=useRef(false);
  const pending=useRef(new Map<string,string>());
  const interactive=useRef<HTMLDivElement>(null);
  const menu=useRef<HTMLButtonElement>(null);
  const extra=options.slice(4);
  const Feature=features[tab];
  const permitted=canVisit(staff,tab,adminMenus.includes(tab)?null:subject);
  function move(next:string,sub=subject){
    setTab(next);setSubject(sub);expand(false);notify('');fail('');
    if(!preview)window.history.replaceState(null,'','/office?tab='+next+'&subject='+sub);
    window.scrollTo(0,0);
  }
  useEffect(()=>{
    if(!message)return;
    const timer=setTimeout(()=>notify(''),3500);
    return ()=>clearTimeout(timer);
  },[message]);
  useEffect(()=>{
    if(!expanded)return;
    const close=(e:KeyboardEvent)=>{if(e.key==='Escape'){expand(false);menu.current?.focus();}};
    window.addEventListener('keydown',close);
    interactive.current?.querySelector('button')?.focus();
    return ()=>window.removeEventListener('keydown',close);
  },[expanded]);
  async function refresh(){
    if(preview)return;
    const updated:OfficeData=await request();
    if(updated.currentStaff.id!==staff.id||updated.currentStaff.role!==staff.role||
      updated.currentStaff.subjects.join()!==staff.subjects.join()){
      window.location.replace('/office');return;
    }
    setData(updated);
  }
  const run:OfficeProps['run']=async(action,payload)=>{
    if(lock.current)throw new Error('저장 중이에요.');
    lock.current=true;setBusy(true);notify('');fail('');
    try{
      let result;
      if(preview){
        const copy=structuredClone(data);
        result=editSample(copy,action,payload)??{ok:true};
        if(action!=='compare')setData(copy);
      }else{
        const key=JSON.stringify([action,payload]);
        const request_id=pending.current.get(key)??crypto.randomUUID();
        pending.current.set(key,request_id);
        result=await request({method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({action,payload:{...payload,request_id}})});
        pending.current.delete(key);
        if(action!=='compare'){
          try{await refresh();}catch{fail('저장됐지만 목록을 갱신하지 못했어요. 새로고침해 주세요.');}
        }
      }
      if(action!=='compare')notify(preview?'미리보기 화면에만 반영했어요.':'저장했어요.');
      return result;
    }catch(e){fail(e instanceof Error?e.message:'저장하지 못했어요.');throw e;}
    finally{setBusy(false);lock.current=false;}
  };
  const props={data,admin,subject,preview,busy,refresh,run};
  function choosePersona(role:Persona){
    setData(sample(role));move('home',role==='owner'?'english':role);
  }
  function navItem([id,label,Icon]:typeof tabs[number]){
    return <button type="button" key={id} aria-current={id===tab?'page':undefined} disabled={busy} onClick={()=>move(id)}>
      <Icon size={20}/>{label}</button>;
  }
  return <div className="office" data-area="office">
    <header className="office-head">
      <div className="brand"><Logo size={32} label="EnM"/> 선생님</div>
      <div className="row">
        {preview?<label className="persona"><select aria-label="미리보기 역할" disabled={busy} value={admin?'owner':subject}
          onChange={e=>choosePersona(e.target.value as Persona)}>
          <option value="owner">관리자</option><option value="english">영어 강사</option><option value="math">수학 강사</option>
        </select></label>:<>
          {staff.role==='owner'&&<a href="/student/homework" className="muted">학생 앱</a>}
          <button className="icon" aria-label="새로고침" disabled={busy} onClick={()=>{fail('');refresh().catch(e=>fail(e.message));}}><RefreshCw size={18}/></button>
          <form action="/auth/signout" method="post"><button className="icon" aria-label="로그아웃"><LogOut size={19}/></button></form>
        </>}
      </div>
    </header>
    <div className="office-frame">
      <nav className="rail" aria-label="운영실 전체 메뉴">{options.map(t=>
        <div key={t[0]}>{t[0]==='payments'&&<small>운영 관리</small>}{navItem(t)}</div>)}</nav>
      <main>
        {preview&&<p className="sample">미리보기 · 가상 데이터만 사용하며 새로고침하면 초기화돼요.</p>}
        <div className="row page-title"><h1>{tab==='home'?'오늘의 수업':tabs.find(t=>t[0]===tab)?.[1]}</h1>
          {!adminMenus.includes(tab)&&<div className="segmented subject" aria-label="담당 과목">
            {available.map(s=><button key={s} aria-pressed={subject===s} disabled={busy} onClick={()=>move(tab,s)}>{subjects[s]}</button>)}
          </div>}</div>
        {error&&<div className="office-error" role="alert">{error}</div>}
        {message&&<div className="office-toast" role="status">{message}</div>}
        <div key={tab+subject+staff.id}>
          {!permitted?<p>이 메뉴를 열 권한이 없어요.</p>:
            tab==='home'?<Dashboard {...props} open={move}/>:tab==='staff'?<Team {...props}/>:
            Feature?<Feature {...props}/>:<Operations tab={tab} {...props}/>}
        </div>
      </main>
    </div>
    {expanded&&<div className="shade" onClick={()=>expand(false)}/>}
    {expanded&&<div className="office-more" ref={interactive} id="office-more">
      <div className="row"><h2>전체 메뉴</h2><button className="icon" aria-label="닫기" onClick={()=>{expand(false);menu.current?.focus();}}><X size={20}/></button></div>
      <nav aria-label="추가 메뉴">{extra.map(navItem)}</nav>
    </div>}
    <nav className="dock" aria-label="주 메뉴">{options.slice(0,4).map(navItem)}
      <button ref={menu} aria-expanded={expanded} aria-controls="office-more" aria-current={extra.some(t=>t[0]===tab)?'page':undefined} onClick={()=>expand(!expanded)}>
        <Menu size={20}/>더보기</button></nav>
  </div>;
}
