'use client';
import {useState, type FormEvent} from 'react';
import type {Config} from '@/lib/config';
import {keepSignedIn} from '@/lib/family';
import {createClient} from '@/lib/supabase/browser';

function explain(error: unknown) {
  const message = error instanceof Error ? error.message : '';
  if (/Invalid login credentials/.test(message)) return '이메일 또는 비밀번호를 확인해 주세요.';
  if (/Email not confirmed/.test(message)) return '이메일 인증을 먼저 완료해 주세요.';
  return '로그인하지 못했어요. 연결 상태를 확인하고 다시 시도해 주세요.';
}

export default function LoginForm({config}: {config: Config | null}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !config) return;
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      const {error} = await createClient(config).auth.signInWithPassword({
        email: String(form.get('email')).trim().toLowerCase(),
        password: String(form.get('password')),
      });
      if (error) throw error;
      await keepSignedIn();
      window.location.replace('/');
    } catch (e) {
      setError(explain(e));
      setBusy(false);
    }
  }

  // method="post": 스크립트가 뜨기 전에 눌러도 비밀번호가 주소에 남지 않는다.
  return <form onSubmit={submit} method="post">
    <label>이메일<input name="email" type="email" required autoComplete="email"/></label>
    <label>비밀번호<input name="password" type="password" required autoComplete="current-password"/></label>
    {error && <p role="alert" className="error">{error}</p>}
    {!config && <p role="status" className="error">로그인 서버가 아직 연결되지 않았어요.</p>}
    <button className="second" disabled={busy || !config}>{busy ? '로그인 중…' : '로그인'}</button>
  </form>;
}
