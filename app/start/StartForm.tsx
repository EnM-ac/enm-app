'use client';
import {useEffect, useState, type FormEvent} from 'react';
import OpenOutside from '@/components/OpenOutside';
import type {Config} from '@/lib/config';
import {explain, family, keepSignedIn, showCode, startUrl, studentLoginCode} from '@/lib/family';
import {createClient} from '@/lib/supabase/browser';

export default function StartForm({config}: {config: Config | null}) {
  const [code, setCode] = useState('');
  const [link, setLink] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    function read() {
      if (!window.location.hash) return;
      const value = studentLoginCode(new URLSearchParams(window.location.hash.slice(1)).get('code') ?? '');
      if (value) {
        setCode(showCode(value));
        setLink(startUrl(window.location.origin, value));
      }
      window.history.replaceState(null, '', window.location.pathname);
    }
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !config) return;
    const value = studentLoginCode(code);
    if (!value) return setError('학생 코드 10자를 확인해 주세요.');
    setBusy(true);
    setError('');
    try {
      const auth = createClient(config).auth;
      // 코드를 잘못 넣고 다시 시도할 때 익명 계정을 새로 만들지 않는다.
      const {data: {user}} = await auth.getUser();
      if (!user) {
        const {error} = await auth.signInAnonymously();
        if (error) throw error;
      }
      await family(config, 'login', {code: value});
      await keepSignedIn();
      window.location.replace('/');
    } catch (e) {
      setError(explain(e));
      setBusy(false);
    }
  }

  return <>
    <OpenOutside url={link}/>
    <form onSubmit={submit} method="post">
      <label>학생 코드<input name="code" className="code" value={code} onChange={e => setCode(e.target.value)} required
        placeholder="XXXXX-XXXXX" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={16}/></label>
      {error && <p role="alert" className="error">{error}</p>}
      {!config && <p role="status" className="error">로그인 서버가 아직 연결되지 않았어요.</p>}
      <button className="button" disabled={busy || !config}>{busy ? '들어가는 중…' : '시작하기'}</button>
    </form>
  </>;
}
