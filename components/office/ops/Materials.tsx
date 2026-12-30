import {useState} from 'react';
import type {OfficeProps} from '@/lib/office/model';
import type {Material, MaterialVersion} from '@/lib/office/ops/types';
import {canApproveMaterial, approverNames} from '@/lib/office/ops/domain';
import {time} from '@/lib/office/ops/actions';
import {Editor, Segments} from './Forms';
import Books from './Books';

const states = {draft:'초안',pending:'검토 대기',approved:'승인 완료',changes_requested:'수정 요청'};
function Draft(props: OfficeProps & {close:()=>void; row?:Material; version?:MaterialVersion}) {
  const {row,version,subject}=props;
  return <Editor {...props} action={row ? 'material.revise' : 'material.create'}
    submit={row ? '새 버전 저장' : '초안 저장'} payload={v=>{
      if (!v.title || !(v.body || v.file_path)) throw new Error('자료 제목과 내용 또는 링크를 입력해 주세요.');
      if (v.file_path && (!URL.canParse(v.file_path) || !/^https:\/\/\S+$/.test(v.file_path))) throw new Error('https로 시작하는 자료 링크를 입력해 주세요.');
      return {...v,...(row ? {id:row.id,revision:row.revision} : {subject})};
    }}>
    <label>자료 제목<input name="title" required maxLength={200} defaultValue={row?.title}/></label>
    <label>내용<textarea name="body" rows={4} maxLength={50000} defaultValue={version?.body}/></label>
    <label>자료 링크<input name="file_path" type="url" maxLength={2000} placeholder="https://" defaultValue={version?.file_path}/></label>
  </Editor>;
}

function Content({version:v}: {version: MaterialVersion}) {
  return <div className="stack">
    {v.body && <p style={{whiteSpace:'pre-wrap'}}>{v.body}</p>}
    {v.file_path?.startsWith('https://') && <a className="secondary" href={v.file_path} target="_blank" rel="noopener noreferrer">자료 열기 ↗</a>}
    {v.review_note && <p>검토 의견 · {v.review_note}</p>}
  </div>;
}

function Document(props: OfficeProps & {row:Material; versions:MaterialVersion[]}) {
  const {row,versions,data,admin}=props;
  const [editing,setEditing]=useState(false);
  const [v,...archive]=versions;
  return <article className="panel stack">
    <div className="row"><strong>{row.title}</strong>{v && <span className="pill">v{v.version} · {states[v.status]}</span>}</div>
    {v && <Content version={v}/>}
    {archive.length>0 && <details><summary>이전 버전 {archive.length}개</summary>
      {archive.map(a=><div key={a.id} className="item">
        <strong>v{a.version} · {states[a.status]} · {time(a.created_at)}</strong><Content version={a}/>
      </div>)}
    </details>}
    {editing ? <Draft {...props} version={v} close={()=>setEditing(false)}/> : <>
      {v?.status==='draft' && (admin || v.created_by===data.currentStaff.id) &&
        <Editor {...props} action="material.submit" submit="승인 요청" payload={()=>({id:v.id})}>{null}</Editor>}
      {v?.status==='pending' && canApproveMaterial(data.currentStaff,row.subject) &&
        <Editor {...props} action="material.review" submit="검토 결과 저장" payload={f=>{
          if (f.decision==='changes_requested' && !f.review_note) throw new Error('수정할 내용을 적어 주세요.');
          return {id:v.id,...f};
        }}>
          <label>검토 결과<select name="decision" defaultValue="" required>
            <option value="">결과 선택</option><option value="approved">승인</option><option value="changes_requested">수정 요청</option>
          </select></label>
          <label>검토 의견<textarea name="review_note" maxLength={10000}/></label>
        </Editor>}
      {v?.status!=='pending' && <div className="row">
        <button className="secondary" onClick={()=>setEditing(true)}>새 버전 작성</button></div>}
    </>}
  </article>;
}

export default function Materials(props: OfficeProps) {
  const [view,setView]=useState('review');
  if (!props.admin) return <Reviews {...props}/>;
  return <div className="stack">
    <Segments labels={{review:'자료 검토',books:'교재 PDF'}} value={view} onChange={setView}/>
    {view==='books' ? <Books {...props}/> : <Reviews {...props}/>}
  </div>;
}

function Reviews(props: OfficeProps) {
  const {data,subject}=props;
  const [adding,setAdding]=useState(false);
  const [filter,setFilter]=useState('all');
  const rows = data.materials.filter(m=>m.subject===subject).map(row=>({row,
    versions:data.material_versions.filter(v=>v.material_id===row.id).sort((a,b)=>b.version-a.version)}))
    .filter(item=>filter==='all'||item.versions[0]?.status===filter);
  return <div className="stack">
    <section className="panel stack">
      <div className="row"><h2>수업 자료</h2>
        {!adding && <button className="primary" onClick={()=>{setFilter('all');setAdding(true);}}>자료 등록</button>}</div>
      <p>{props.admin ? '과목 승인 담당 · '+approverNames(data.staff,subject) : '검토 요청을 보내면 과목 담당 관리자가 확인해요.'}</p>
      {adding ? <Draft {...props} close={()=>setAdding(false)}/> :
        <Segments labels={{all:'전체',pending:'검토 대기',changes_requested:'수정 요청'}} value={filter} onChange={setFilter}/>}
    </section>
    {rows.map(item=><Document {...props} {...item} key={item.row.id+'-'+item.row.revision}/>)}
    {!rows.length && <p className="empty-state">해당하는 자료가 없어요.</p>}
  </div>;
}
