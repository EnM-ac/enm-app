import {useState,type FormEvent} from 'react';
import {subjects,type OfficeProps,type Staff} from '@/lib/office/model';

export default function Team({data,run,busy,preview}:OfficeProps){
  const [editing,set]=useState<Staff|null>();
  const owner=data.currentStaff.role==='owner';
  async function save(ev:FormEvent<HTMLFormElement>){
    ev.preventDefault();
    const f=new FormData(ev.currentTarget);
    try{
      await run('staff.save',{id:editing?.id,name:f.get('name'),email:f.get('email'),subject:f.get('subject'),
        active:f.get('active')==='on',updated_at:editing?.updated_at});
      set(undefined);
    }catch{/* 저장 오류는 공통 상태 메시지에 표시한다. */}
  }
  return <div className="stack">
    <div className="row"><p>전담 강사는 배정된 수강과 과목만 볼 수 있어요.</p>
      {owner&&<button className="primary" onClick={()=>set(null)}>강사 추가</button>}</div>
    {editing!==undefined&&owner&&<form className="panel stack" key={editing?.id??'new'} onSubmit={save}>
      <h2>{editing?'담당 권한 수정':'수업 전담 강사 등록'}</h2>
      <div className="fields">
        <label>표시 이름<input required name="name" defaultValue={editing?.name} maxLength={80}/></label>
        <label>담당 과목<select name="subject" defaultValue={editing?.subjects[0]}>
          <option value="english">영어</option><option value="math">수학</option></select></label>
      </div>
      {!editing&&<><label>인증된 강사 이메일<input type="email" name="email" autoComplete="off" required/></label>
        <p className="help">{preview?'가상 계정 정보만 입력해 주세요.':'Supabase에서 이메일 인증을 마친 강사 전용 계정을 연결해요. 관리자 권한은 부여되지 않아요.'}</p></>}
      <label className="check"><input type="checkbox" name="active" defaultChecked={editing?.active??true}/>운영실 접근 허용</label>
      <div className="row"><button type="button" className="secondary" onClick={()=>set(undefined)}>취소</button>
        <button className="primary" disabled={busy}>권한 저장</button></div>
    </form>}
    <div className="list">{data.staff.map(s=><div key={s.id} className="item row">
      <div><strong>{s.name}</strong><p>{['owner','ops'].includes(s.role)?'관리자':'수업 전담'} · {s.subjects.map(x=>subjects[x]).join(' · ')||'운영'}{!s.active?' · 사용 중지':''}</p></div>
      {owner&&['teacher','english_lead'].includes(s.role)&&<button className="secondary" onClick={()=>set(s)}>권한 수정</button>}
    </div>)}</div>
  </div>;
}
