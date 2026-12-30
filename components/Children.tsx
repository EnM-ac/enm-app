'use client';
import {useRouter} from 'next/navigation';
import {useState, type FormEvent} from 'react';
import {Users} from 'lucide-react';
import {Empty} from '@/components/Marks';
import {siteOf} from '@/lib/app';
import type {Config} from '@/lib/config';
import {explain, family, showCode, startUrl, type Child} from '@/lib/family';

/** 학부모의 자녀 관리. config가 없으면 견본이라 아무것도 저장하지 않는다. */
export default function Children({items, config}: {items: Child[]; config: Config | null}) {
  if (!items.length) return <Empty icon={Users}>연결된 자녀가 없어요. 선생님이 보낸 초대 링크를 열어 주세요.</Empty>;
  return <>{items.map(child => <ChildCard key={child.id} child={child} config={config}/>)}</>;
}

function ChildCard({child, config}: {child: Child; config: Config | null}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  // 목록을 다시 읽는 동안에도 옛 코드가 아니라 방금 받은 코드를 보여 준다. 목록이 바뀌면 목록의 값을 쓴다.
  const [issued, setIssued] = useState<{code: string; before: string | null}>();
  const code = issued && issued.before === child.login_code ? issued.code : child.login_code;

  async function run(action: string, payload: object, message: string) {
    if (busy || !config) return;
    setBusy(true);
    setError('');
    setDone('');
    try {
      const result = await family<{login_code?: string}>(config, action, {student_id: child.id, ...payload});
      if (result.login_code) setIssued({code: result.login_code, before: child.login_code});
      setDone(message);
      router.refresh();
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  }

  function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run('nickname', {nickname: String(new FormData(event.currentTarget).get('nickname')).trim()}, '닉네임을 저장했어요.');
  }

  function reissue() {
    if (window.confirm('새 코드를 만들면 이전 코드는 쓸 수 없고, 자녀가 로그인한 모든 기기에서 로그아웃돼요. 만들까요?'))
      run('issue', {reissue: true}, '새 코드를 만들었어요. 자녀에게 다시 알려 주세요.');
  }

  async function copy() {
    if (!code) return;
    setError('');
    try {
      await navigator.clipboard.writeText(startUrl(siteOf('student', window.location.origin), code));
      setDone('로그인 링크를 복사했어요. 자녀에게만 보내 주세요.');
    } catch {
      setError('복사하지 못했어요. 위 코드를 직접 알려 주세요.');
    }
  }

  return <section className="child" aria-label={`${child.code} 자녀`}>
    <h2>{child.nickname || child.code} <small>{child.code} · {child.class_name}</small></h2>
    <form onSubmit={rename}>
      <label>닉네임<input name="nickname" defaultValue={child.nickname} required maxLength={20} autoComplete="off"/></label>
      <p>학생 화면에는 실명 대신 닉네임이 보여요.</p>
      <button className="second" disabled={busy || !config}>닉네임 저장</button>
    </form>
    <div className="login-code">
      <b>학생 로그인 코드</b>
      {!child.consented && <p>보호자 동의를 마치면 코드를 만들 수 있어요.</p>}
      {child.consented && !code &&
        <button className="button" disabled={busy || !config} onClick={() => run('issue', {}, '학생 코드를 만들었어요.')}>학생 코드 만들기</button>}
      {code && <>
        <output>{showCode(code)}</output>
        <button className="button" onClick={copy}>로그인 링크 복사</button>
        <button className="plain" disabled={busy || !config} onClick={reissue}>새 코드로 바꾸기</button>
      </>}
    </div>
    {error && <p role="alert" className="error">{error}</p>}
    {done && <p role="status">{done}</p>}
  </section>;
}
