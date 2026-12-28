'use client';

import {useEffect,useState,type FormEvent} from 'react';
import type {OfficeProps} from '@/lib/office/model';
import {config} from '@/lib/config';
import {createClient} from '@/lib/supabase/browser';
import {bucket,inspectBook,type Book,type Ticket} from '@/lib/office/ops/books';
import {studentLabel,subjectNames} from '@/lib/office/ops/actions';

const endpoint='/api/office/books';
async function request<T>(body?:Record<string,unknown>):Promise<T> {
  const res=await fetch(endpoint,body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}
    : {cache:'no-store'});
  const result=await res.json();
  if (!res.ok) throw new Error(result.error||'교재실에 연결하지 못했어요.');
  return result;
}

async function upload(file:File, fields:Record<string,unknown>, enrollment_ids:string[]) {
  if (!config) throw new Error('저장소 연결을 확인해 주세요.');
  const ticket=await request<Ticket>({action:'begin',...fields,pdf_size:file.size});
  const {id,revision}=ticket;
  try {
    // Send bytes directly to the private bucket as the signed-in administrator.
    const pdf=file.slice(0,file.size,'application/pdf');
    const result=await createClient(config).storage.from(bucket).upload(ticket.path,pdf,
      {contentType:'application/pdf',upsert:false,cacheControl:'0'});
    if (result.error) throw new Error('저장 공간과 연결 상태를 확인해 주세요.');
    await request({action:'finish',id,revision,enrollment_ids});
  } catch (error) {
    try {
      const current=(await request<Book[]>()).find(row=>row.id===id);
      if (current?.state==='ready') return;
      if (current?.state==='uploading') await request({action:'discard',id,revision});
    } catch {throw new Error('저장 결과를 확인하지 못했어요. 목록을 다시 불러와 주세요.');}
    throw error;
  }
}

export default function Books({data,subject,admin,preview}:OfficeProps) {
  const [books,setBooks]=useState<Book[]>([]);
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(false);
  const [generation,reload]=useState(0);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [selected,setSelected]=useState<string[]>([]);
  const [local,setLocal]=useState<File|null>(null);
  const [url,setUrl]=useState('');
  useEffect(()=>{
    if (!local || !preview) return;
    const value=URL.createObjectURL(local.slice(0,local.size,'application/pdf'));
    setUrl(value);
    return ()=>URL.revokeObjectURL(value);
  },[local,preview]);
  useEffect(()=>{
    if (preview || !admin) return;
    let alive=true;
    setLoading(true);
    request<Book[]>().then(rows=>{if(alive)setBooks(rows.filter(row=>row.subject===subject));})
      .catch(()=>{if(alive)setError('교재 목록을 불러오지 못했어요. 다시 시도해 주세요.');})
      .finally(()=>{if(alive)setLoading(false);});
    return ()=>{alive=false;};
  },[subject,preview,admin,generation]);
  if (!admin) return null;
  const options=data.enrollments.filter(e=>e.subject===subject && e.status==='active' &&
    data.students.some(s=>s.id===e.student_id && s.status==='active') && data.staff.some(t=>t.id===e.teacher_id && t.active));
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!admin || busy) return;
    const form=event.currentTarget;
    const input=new FormData(form);
    const pdf=input.get('pdf');
    setBusy(true);setError('');setMessage('');setLocal(null);setUrl('');
    try {
      if (!(pdf instanceof File)) throw new Error('PDF 파일을 선택해 주세요.');
      await inspectBook(pdf);
      if (preview) {setLocal(pdf);setMessage('PDF 형식을 확인했어요. 이 기기에서만 열 수 있어요.');return;}
      const title=String(input.get('title')||'').trim();
      if (!title || selected.some(id=>!options.some(o=>o.id===id))) throw new Error('제목과 공유 대상을 확인해 주세요.');
      await upload(pdf,{subject,title,description:String(input.get('description')||'').trim()},selected);
      setMessage(selected.length ? '선택한 수강생에게 공개했어요.' : '교재를 비공개로 저장했어요.');
      form.reset();setSelected([]);reload(n=>n+1);
    } catch(e) {
      setError(e instanceof Error && /^[가-힣]/.test(e.message) ? e.message : '교재를 처리하지 못했어요. 목록과 연결 상태를 확인해 주세요.');
    } finally {setBusy(false);}
  }
  return <div className="stack">
    <form className="panel stack" onSubmit={submit}>
      <h2>{subjectNames[subject]} 교재 PDF</h2>
      {preview ? <p>체험 화면에서는 파일을 선택해 이 기기에서 확인할 수 있어요. 저장하거나 배포하지 않아요.</p> : <>
        <label>교재 제목<input name="title" required maxLength={120} disabled={busy}/></label>
        <label>설명<textarea name="description" maxLength={3000} disabled={busy}/></label>
      </>}
      <label>교재 파일 · 최대 40MB<input type="file" accept=".pdf,application/pdf" name="pdf" required disabled={busy}
        onChange={()=>{setMessage('');setError('');setLocal(null);setUrl('');}}/></label>
      {!preview && <details>
        <summary>공유할 수강생 · {selected.length ? selected.length+'명' : '비공개'}</summary>
        <p className="help">선택한 수강생만 기존 교재실에서 열 수 있어요. 선택하지 않으면 비공개로 저장돼요.</p>
        {options.map(e=><label className="check" key={e.id}><input type="checkbox" checked={selected.includes(e.id)}
          disabled={busy} onChange={event=>setSelected(event.target.checked ? [...selected,e.id] : selected.filter(id=>id!==e.id))}/>
          {studentLabel(data.students.find(s=>s.id===e.student_id))} · {e.class_name || e.grade}</label>)}
        {!options.length && <p>이 과목을 수강 중인 학생이 없어요.</p>}
      </details>}
      <div className="row">
        <button className="primary" disabled={busy}>{busy?'처리 중…':preview?'PDF 확인':selected.length?selected.length+'명에게 공개':'비공개 업로드'}</button>
        {preview && url && <a href={url} target="_blank" rel="noopener noreferrer" className="secondary">PDF 열기</a>}
      </div>
      {error && <p role="alert" className="error">{error}</p>}
      {message && <p role="status">{message}</p>}
    </form>
    {!preview && <section className="panel stack">
      <div className="row"><h2>등록한 교재</h2>
        <button className="secondary" disabled={loading||busy} onClick={()=>{setError('');reload(n=>n+1);}}>새로고침</button></div>
      {loading ? <p>목록을 확인하고 있어요.</p> : books.map(b=><article key={b.id} className="item">
        <div><strong>{b.title}</strong><p>{(b.pdf_size/1048576).toFixed(2)}MB · {b.state!=='ready'?'미완료':b.published?'공유 중':'비공개'}</p>
          {b.description && <p>{b.description}</p>}</div>
        {b.state==='ready' && <a href={endpoint+'?id='+encodeURIComponent(b.id)} target="_blank" rel="noopener noreferrer" className="secondary">PDF 열기</a>}
      </article>)}
      {!loading && !error && !books.length && <p className="empty-state">등록한 교재가 없어요.</p>}
    </section>}
  </div>;
}
