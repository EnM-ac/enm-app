'use client';
import {useEffect, useState, type FormEvent} from 'react';
import OpenOutside from '@/components/OpenOutside';
import type {Config} from '@/lib/config';
import {consentForm} from '@/lib/consent';
import {explain, family, inviteUrl, keepSignedIn, parseInvite, type Invite} from '@/lib/family';
import {createClient} from '@/lib/supabase/browser';

export default function JoinForm({config, signedIn: initial}: {config: Config | null; signedIn: boolean}) {
  // 가입은 됐는데 자녀 연결에서 거절되면, 다시 누를 때 연결만 한다.
  const [signedIn, setSignedIn] = useState(initial);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [link, setLink] = useState<string>();
  const [checked, setChecked] = useState(false);
  const [existing, setExisting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mailed, setMailed] = useState(false);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    function read() {
      if (window.location.hash) {
        const value = parseInvite(window.location.hash);
        setInvite(value);
        setLink(value ? inviteUrl(window.location.origin, value) : undefined);
        // 초대 값이 주소창과 방문 기록에 남지 않게 읽자마자 지운다.
        window.history.replaceState(null, '', window.location.pathname);
      }
      setChecked(true);
    }
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !config || !invite || !consentForm) return;
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      if (!signedIn) {
        const auth = createClient(config).auth;
        const email = String(form.get('email')).trim().toLowerCase();
        const password = String(form.get('password'));
        if (existing) {
          const {error} = await auth.signInWithPassword({email, password});
          if (error) throw error;
        } else {
          const {data, error} = await auth.signUp({email, password, options: {emailRedirectTo: window.location.origin + '/login'}});
          if (error) throw error;
          // 이미 있는 이메일이면 서버가 오류 대신 빈 identities를 준다.
          if (data.user?.identities?.length === 0) throw {code: 'user_already_exists'};
          if (!data.session) {
            setMailed(true);
            setExisting(true);
            setBusy(false);
            return;
          }
        }
        await keepSignedIn();
        setSignedIn(true);
      }
      await family(config, 'join', {...invite, child_name: form.get('child_name'), consent: {version: consentForm.version, items: form.getAll('consent')}});
      window.location.replace('/family');
    } catch (e) {
      setError(explain(e));
      setBusy(false);
    }
  }

  if (!checked) return <p role="status">초대 링크를 확인하고 있어요.</p>;
  if (!invite) return <p role="alert" className="error">초대 링크를 다시 열어 주세요. 링크가 없다면 선생님께 요청해 주세요.</p>;
  if (!started) return <div className="welcome">
    <h2>자녀의 보호자로 초대받았어요</h2>
    <p>{invite.student} · {invite.class}</p>
    <p>숙제 제출과 결과, 리포트를 이 앱에서 볼 수 있어요.</p>
    <OpenOutside url={link}/>
    <button type="button" className="button" onClick={() => setStarted(true)}>시작하기</button>
  </div>;
  return <>
    <OpenOutside url={link}/>
    <p className="invite"><b>{invite.student}</b> {invite.class}</p>
    {mailed && <p role="status">인증 메일을 보냈어요. 메일에서 인증을 마친 뒤 이 화면에서 로그인해 주세요.</p>}
    <form onSubmit={submit} method="post">
      {!signedIn && <>
        <label>이메일<input name="email" type="email" required autoComplete="email"/></label>
        <label>비밀번호<input name="password" type="password" required minLength={8}
          autoComplete={existing ? 'current-password' : 'new-password'}/></label>
      </>}
      <label>자녀 이름<input name="child_name" required maxLength={80} autoComplete="off"/></label>
      <p>선생님이 등록한 이름과 같은지만 확인하고, 입력한 값은 따로 저장하지 않아요.</p>
      {consentForm?.items.map(item => <label key={item.id} className="check">
        <input type="checkbox" name="consent" value={item.id} required/>{item.label}
      </label>)}
      {!consentForm && <p role="status" className="error">보호자 동의 화면을 준비하고 있어요. 준비가 끝나면 가입할 수 있어요.</p>}
      {error && <p role="alert" className="error">{error}</p>}
      {!config && <p role="status" className="error">로그인 서버가 아직 연결되지 않았어요.</p>}
      <button className="button" disabled={busy || !config || !consentForm}>
        {busy ? '연결 중…' : signedIn ? '자녀 연결하기' : existing ? '로그인하고 연결하기' : '가입하고 연결하기'}
      </button>
      {!signedIn && <button type="button" className="plain" onClick={() => { setExisting(!existing); setError(''); }}>
        {existing ? '처음 가입해요' : '이미 계정이 있어요'}
      </button>}
    </form>
  </>;
}
