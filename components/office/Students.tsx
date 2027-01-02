'use client';

import {useCallback, useEffect, useRef, useState, type FormEvent} from 'react';
import {Trash2} from 'lucide-react';
import {siteOf} from '@/lib/app';
import type {OfficeProps} from '@/lib/office/model';
import {parentInviteUrl, studentAccess, studentCode, subjectStudents} from '@/lib/office/students';

const names = {math: '수학', english: '영어'};
const statusLabels = {active: '수강 중', paused: '휴원', ended: '종료'};
type Data = OfficeProps['data'];
type Entry = {student?: Data['students'][number]; enrollment?: Data['enrollments'][number]};

function Registration({data, subject, busy, run, entry, close}: OfficeProps & {entry: Entry; close: () => void}) {
  const [id, setId] = useState(entry.student?.id ?? '');
  const [error, setError] = useState('');
  const occupied = new Set(data.enrollments.filter(e => e.subject === subject).map(e => e.student_id));
  const others = data.students.filter(s => !occupied.has(s.id));
  const student = entry.student ?? others.find(s => s.id === id);
  const enrollment = entry.enrollment;
  const teachers = data.staff.filter(t => t.active && t.subjects.includes(subject));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    const input = new FormData(event.currentTarget);
    const read = (key: string) => String(input.get(key) ?? '').trim();
    let code;
    try { code = studentCode(read('code')); }
    catch (e) { setError((e as Error).message); return; }
    if (id && !student) { setError('학생 정보가 변경됐어요. 다시 선택해 주세요.'); return; }
    try {
      await run('register', {
        ...(student && {student_id: student.id, revision: student.revision}),
        ...(enrollment && {enrollment_id: enrollment.id, enrollment_revision: enrollment.revision}),
        subject, code, name: read('name'), grade: read('grade'), class_name: read('class_name'),
        teacher_id: read('teacher_id'), under_14: read('age') === 'under', mode: read('mode'),
        status: read('status'), student_status: read('student_status') || 'active',
      });
      close();
    } catch { /* 요청 오류는 운영실 상단에 표시한다. */ }
  }

  return <section className="panel stack">
    <div className="row">
      <h2>{entry.student ? '학생 정보 수정' : '학생 등록'}</h2>
      <span className="pill">{names[subject]}</span>
    </div>
    {!entry.student && others.length > 0 && <label>등록 대상
      <select value={id} onChange={e => {setId(e.target.value); setError('');}}>
        <option value="">새 학생</option>
        {others.map(s => <option key={s.id} value={s.id}>기존 학생 · {s.code} {s.name} 수강 추가</option>)}
      </select>
    </label>}
    <form key={id} className="stack" onSubmit={submit}>
      <div className="grid2">
        <label>학생 이름<input name="name" required maxLength={80} autoComplete="off" defaultValue={student?.name}/></label>
        <label>학생 코드<input name="code" required maxLength={5} placeholder="S01" autoComplete="off"
          defaultValue={student?.code || ''} autoCapitalize="characters"/></label>
        <label>학년<input name="grade" required maxLength={80} placeholder="중2" defaultValue={student?.grade}/></label>
        <label>반<input name="class_name" required maxLength={40} placeholder="기초반" defaultValue={student?.class_name || ''}/></label>
        <label>나이 구분<select name="age" required defaultValue={student?.under_14 == null ? '' : student.under_14 ? 'under' : 'over'}>
          <option disabled value="">선택해 주세요</option><option value="under">만 14세 미만</option><option value="over">만 14세 이상</option>
        </select></label>
        <label>수업 방식<select name="mode" defaultValue={student?.mode ?? 'offline'}>
          <option value="offline">대면</option><option value="online">온라인</option><option value="hybrid">대면과 온라인 병행</option>
        </select></label>
        {student && <label>전체 재원 상태<select name="student_status" defaultValue={student.status}>
          <option value="active">재원</option><option value="paused">휴원</option><option value="ended">종료</option>
        </select></label>}
      </div>
      {student && <p className="help">위 정보는 두 과목에 함께 적용돼요. 학생 코드나 반, 나이 구분이 바뀌면 이전 초대 링크는 사용할 수 없어요.</p>}
      <div className="grid2">
        <label>{names[subject]} 담당 강사<select name="teacher_id" required
          defaultValue={teachers.some(t => t.id === enrollment?.teacher_id) ? enrollment?.teacher_id : teachers.length === 1 ? teachers[0].id : ''}>
          <option disabled value="">선택해 주세요</option>
          {teachers.map(t => <option value={t.id} key={t.id}>{t.name}</option>)}
        </select></label>
        <label>{names[subject]} 수강 상태<select name="status" defaultValue={enrollment?.status ?? 'active'}>
          <option value="active">수강 중</option><option value="paused">휴원</option><option value="ended">종료</option>
        </select></label>
      </div>
      {!teachers.length && <p role="alert">강사 관리에서 {names[subject]} 강사를 먼저 배정해 주세요.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        <button className="primary" disabled={busy || !teachers.length}>{enrollment ? '변경 저장' : student ? '수강 추가' : '등록하기'}</button>
        <button className="secondary" type="button" disabled={busy} onClick={close}>취소</button>
      </div>
    </form>
  </section>;
}

function Guardians({student, data, run, busy, preview}: OfficeProps & {student: NonNullable<Entry['student']>}) {
  const [inviteLink, setInviteLink] = useState('');
  const [access, setAccess] = useState<ReturnType<typeof studentAccess> | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [manualLink, setManualLink] = useState(false);
  const generation = useRef(0);
  const [message, setMessage] = useState('');
  const linked = data.guardians.filter(g => g.student_id === student.id);
  const active = student.status === 'active' && data.enrollments.some(e => e.student_id === student.id && e.status === 'active');
  const canInvite = active && !!student.code && !!student.class_name;
  const consented = linked.some(g => g.consented);
  const canIssue = active && linked.some(g => g.consented && g.login_ready);

  const clear = useCallback(() => {
    generation.current++;
    setConfirming(false);
    setAccess(null);
    setInviteLink('');
    setManualLink(false);
    setMessage('');
  }, []);

  // A late response must not reveal a code after leaving and reopening the app.
  useEffect(() => {
    const hide = () => { if (document.hidden) clear(); };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', clear);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', clear);
    };
  }, [clear]);

  useEffect(() => {
    if (!access && !inviteLink) return;
    if (document.hidden) { clear(); return; }
    const timeout = window.setTimeout(clear, 120000);
    return () => window.clearTimeout(timeout);
  }, [access, inviteLink, clear]);

  async function invite() {
    if (busy || !canInvite || !window.confirm('새 링크를 발급하면 이 학생의 이전 초대 링크는 사용할 수 없어요. 발급할까요?')) return;
    clear();
    const current = generation.current;
    try {
      const result = await run('invite', {student_id: student.id});
      if (document.hidden || current !== generation.current) return;
      setInviteLink(parentInviteUrl(siteOf('parent', window.location.origin), result));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '링크를 발급하지 못했어요.');
    }
  }

  async function reissue() {
    if (!confirming || !canIssue || busy) return;
    clear();
    const current = generation.current;
    try {
      const result = await run('reissue', {student_id: student.id});
      if (document.hidden || current !== generation.current) return;
      setAccess(studentAccess(siteOf('student', window.location.origin), result?.login_code));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '학생 로그인 코드를 확인하지 못했어요.');
    }
  }

  async function unlink(id: string) {
    if (busy || !window.confirm('이 보호자와 학생의 연결을 해제하고 기존 초대 링크를 무효화할까요?')) return;
    clear();
    try {
      await run('unlink', {id});
      setMessage('연결을 해제했어요.');
    } catch { /* 오류는 운영실에서 표시한다. */ }
  }

  async function copy(value: string, title: string) {
    const current = generation.current;
    try {
      await navigator.clipboard.writeText(value);
      if (current !== generation.current) return;
      setManualLink(false);
      setMessage(title+' 복사 완료');
    } catch {
      if (current !== generation.current) return;
      setManualLink(value === access?.url);
      setMessage(title+' 입력란을 눌러 직접 복사해 주세요.');
    }
  }

  return <div className="stack">
    <h3>연결된 학부모 {linked.length}명</h3>
    {linked.length === 0 && <p>아직 연결된 학부모가 없어요.</p>}
    {linked.map(g => <div className="row" key={g.id}>
      <span>{g.label}</span>
      <span className="pill">{g.consented ? '동의 완료' : '동의 필요'}</span>
      <button className="danger" disabled={busy} onClick={() => unlink(g.id)}>연결 해제</button>
    </div>)}
    <div className="row">
      <button className="secondary" disabled={busy || !canInvite} onClick={invite}>학부모 초대 링크 발급</button>
      <button className="secondary" disabled={busy || !canIssue || confirming}
        onClick={() => {clear(); setConfirming(true);}}>학생 로그인 코드 재발급</button>
    </div>
    {!canInvite && <p className="help">학생 코드와 반이 등록된 재원생이 수강 중일 때 초대할 수 있어요.</p>}
    {active && !canIssue && <p className="help">{consented ? '학생 코드 로그인 연동을 준비하고 있어요.' :
      '학부모가 자녀를 연결하고 동의를 마치면 학생 로그인 코드를 재발급할 수 있어요.'}</p>}
    {confirming && canIssue && <div className="item stack" role="group" aria-label="로그인 코드 변경 확인">
      <strong>{student.code} 학생의 로그인 코드를 바꿀까요?</strong>
      <p>이전 코드는 즉시 사용할 수 없고, 이 학생이 로그인한 모든 기기에서 로그아웃돼요.</p>
      <div className="row">
        <button className="secondary" onClick={clear}>취소</button>
        <button className="primary" disabled={busy} onClick={reissue}>새 코드 발급</button>
      </div>
    </div>}
    {inviteLink && canInvite && <>
      <label>{preview ? '연습용 초대 링크' : '학부모 초대 링크'}<input readOnly type="text" value={inviteLink} onFocus={e => e.currentTarget.select()}/></label>
      <p className="help">초대 링크는 만료되지 않아요. 가입이 열린 뒤 학부모에게만 전달하고, 카카오톡에서 받았다면 Safari나 Chrome으로 열도록 안내해 주세요.</p>
      <div className="row">
        <button className="secondary" onClick={() => copy(inviteLink, '초대 링크')}>초대 링크 복사</button>
        <button className="secondary" onClick={clear}>링크 숨기기</button>
      </div>
    </>}
    {access && canIssue && <div className="item stack">
      <label>{preview ? '연습용 로그인 코드' : '새 학생 로그인 코드'}
        <input aria-live="polite" readOnly autoComplete="off" spellCheck={false} value={access.display}
          onFocus={e => e.currentTarget.select()} style={{fontSize:22,fontWeight:700,letterSpacing:'0.08em'}}/>
      </label>
      <p className="help">{preview ? '연습용 코드는 로그인에 쓸 수 없어요.' : '학생 또는 연결된 학부모에게만 알려 주세요.'} 화면을 벗어나거나 2분이 지나면 표시가 사라져요.</p>
      <div className="row">
        <button className="secondary" onClick={() => copy(access.display, '코드')}>코드 복사</button>
        <button className="secondary" onClick={() => copy(access.url, '로그인 링크')}>로그인 링크 복사</button>
        <button className="secondary" onClick={clear}>코드 숨기기</button>
      </div>
      {manualLink && <label>로그인 링크
        <input readOnly autoComplete="off" spellCheck={false} value={access.url}
          onFocus={e => e.currentTarget.select()}/>
      </label>}
    </div>}
    {message && <p role="status">{message}</p>}
  </div>;
}

function Roster(props: OfficeProps) {
  const {data, admin, subject, busy, run} = props;
  const [entry, setEntry] = useState<Entry | null>(null);
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState('');
  const rows = subjectStudents(data.students, data.enrollments, subject, admin)
    .filter(({student: s}) => [s.name, s.code, s.class_name].some(text => text?.toLowerCase().includes(search.trim().toLowerCase())));

  async function remove(student: NonNullable<Entry['student']>, card: HTMLElement | null) {
    if (busy) return;
    const ok = window.confirm(student.name + (student.code ? '(' + student.code + ')' : '') + ' 학생을 삭제할까요?\n'
      + '영어와 수학 수강, 학부모 연결, 로그인 코드가 모두 지워지고 되돌릴 수 없어요.');
    try {
      if (ok) await run('student.delete', {student_id: student.id, revision: student.revision});
      else card?.scrollTo({left: 0, behavior: 'smooth'});
    } catch {
      // 이유는 운영실 상단에 표시한다. 목록 아래쪽에서 눌렀어도 보이게 올린다.
      card?.scrollTo({left: 0});
      window.scrollTo({top: 0, behavior: 'smooth'});
    }
  }

  if (admin && entry) return <Registration {...props} entry={entry} close={() => {setEntry(null); setSearch('');}}/>;
  return <div className="stack">
    <div className="row">
      <span className="muted">학생 {rows.length}명</span>
      {admin && <button className="primary" onClick={() => {setExpanded(''); setEntry({});}}>학생 등록</button>}
    </div>
    <input type="search" placeholder="이름, 학생 코드, 반 검색" aria-label="학생 검색" value={search} onChange={e => setSearch(e.target.value)}/>
    {!rows.length && <p className="empty-state">{search ? '검색 결과가 없어요.' : '아직 등록된 학생이 없어요.'}</p>}
    {rows.map(({student, enrollment}) => {
      const teacher = data.staff.find(t => t.id === enrollment?.teacher_id);
      const card = <section className="panel stack" key={student.id}>
        <div className="row">
          <strong>{student.name}</strong>
          {student.code && <span className="pill">{student.code}</span>}
          <span className="muted">{enrollment ? statusLabels[enrollment.status] : '미배정'}</span>
        </div>
        <p>{[student.grade, student.class_name, teacher && teacher.name + ' 선생님'].filter(Boolean).join(' · ') || '학생 정보가 필요해요.'}</p>
        {admin && <div className="row">
          <button className="secondary" onClick={() => setEntry({student, enrollment})}>{enrollment ? '정보 수정' : '수강 등록'}</button>
          <button className="secondary" aria-expanded={expanded === student.id}
            onClick={() => setExpanded(expanded === student.id ? '' : student.id)}>학부모 연결</button>
        </div>}
        {admin && expanded === student.id && <Guardians {...props} student={student}/>}
      </section>;
      // 왼쪽으로 밀면 휴지통이 나온다. 가로 스크롤이라 키보드로도 닿고, 마우스에서는 늘 보인다.
      return admin ? <div className="swipe" key={student.id}>
        {card}
        <button type="button" className="danger" disabled={busy} aria-label={student.name + ' 학생 삭제'}
          onClick={e => remove(student, e.currentTarget.parentElement)}><Trash2 size={22}/></button>
      </div> : card;
    })}
  </div>;
}

export default function Students(props: OfficeProps) {
  return <Roster key={props.subject + props.data.currentStaff.id} {...props}/>;
}
