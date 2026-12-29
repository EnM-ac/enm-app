'use client';

import {useState, type FormEvent} from 'react';
import type {Config} from '@/lib/config';
import {createClient} from '@/lib/supabase/browser';

// The office entry must return owners to the office. The family login has its
// own landing page and student-code flow, even on the same device.
export default function OfficeLoginForm({config}: {config: Config | null}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !config) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const {error} = await createClient(config).auth.signInWithPassword({
        email: String(form.get('email')).trim().toLowerCase(),
        password: String(form.get('password')),
      });
      if (!error) {
        window.location.replace('/office');
        return;
      }
      setError(error.code === 'email_not_confirmed' ? '이메일 인증을 먼저 완료해 주세요.'
        : error.code === 'invalid_credentials' ? '이메일 또는 비밀번호를 확인해 주세요.'
        : '로그인하지 못했어요. 잠시 후 다시 시도해 주세요.');
    } catch {
      setError('연결 상태를 확인하고 다시 시도해 주세요.');
    }
    setBusy(false);
  }
  return <form onSubmit={signIn} method="post">
    <label>이메일<input name="email" type="email" required autoComplete="email"/></label>
    <label>비밀번호<input name="password" type="password" required autoComplete="current-password"/></label>
    {error && <p role="alert" className="error">{error}</p>}
    {!config && <p role="status" className="error">로그인 서버가 아직 연결되지 않았어요.</p>}
    <button className="button" disabled={busy || !config}>{busy ? '로그인 중…' : '로그인'}</button>
  </form>;
}
