'use client';
import {useRouter} from 'next/navigation';
import {useState} from 'react';
import {siteOf} from '@/lib/app';
import type {Config} from '@/lib/config';
import {explain} from '@/lib/family';
import type {HomeworkTask} from '@/lib/homework';
import {discard, PhotoError, upload} from '@/lib/photo';
import {createClient} from '@/lib/supabase/browser';

/** 숙제 제출. 제출 칸과 초등 문제 풀이가 함께 쓴다. config가 null이면 견본이라 아무것도 보내지 않는다. */
export function useSubmit(item: HomeworkTask, config: Config | null) {
  const router = useRouter();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function send(work: {answers: Record<string, string>} | {photo: Blob}) {
    if (busy || !config) return;
    setBusy('제출 중…');
    setError('');
    let path: string | undefined;
    try {
      if ('photo' in work) path = await upload(config, item.id, work.photo);
      const {error} = await createClient(config).rpc('family_homework', {
        action: 'submit', payload: {id: item.id, revision: item.revision, ...('photo' in work ? {photo: path} : work)},
      });
      if (error) throw error;
    } catch (e) {
      if (path) await discard(config, [path]);
      setError(e instanceof PhotoError ? e.message : explain(e));
      setBusy('');
      return;
    }
    // 학부모 알림(K6)을 보내라고 학부모 앱 서버를 깨운다. 실패해도 제출은 이미 끝났다. 주소가 달라 응답은 읽지 않는다.
    fetch(siteOf('parent', window.location.origin) + '/api/push', {method: 'POST', mode: 'no-cors', keepalive: true}).catch(() => {});
    // 바꿔 낸 경우 예전 사진은 남겨 두지 않는다.
    if ('photo' in work) await discard(config, item.photos);
    // 새 revision이 오면 화면이 이 칸을 새로 그린다.
    router.refresh();
  }

  return {busy, setBusy, error, setError, send, reload: () => router.refresh()};
}
