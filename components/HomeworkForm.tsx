'use client';
import {useRouter} from 'next/navigation';
import {useEffect, useState, type ChangeEvent, type FormEvent} from 'react';
import type {Config} from '@/lib/config';
import {explain} from '@/lib/family';
import {takesAnswers, type HomeworkTask} from '@/lib/homework';
import {discard, openPhoto, PhotoError, shrink, upload} from '@/lib/photo';
import {createClient} from '@/lib/supabase/browser';

/** config가 null이면 견본이다. 입력은 되지만 아무것도 보내지 않는다. */
export default function HomeworkForm({item, config}: {item: HomeworkTask; config: Config | null}) {
  const router = useRouter();
  const typed = takesAnswers(item.kind);
  const locked = item.graded || !item.open;
  const submitted = item.photos.at(-1);
  const [answers, setAnswers] = useState(item.answers);
  const [photo, setPhoto] = useState<Blob>();
  const [shown, setShown] = useState<string>();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  // 새로 고른 사진이 있으면 그것을, 없으면 이미 낸 사진을 보여 준다.
  useEffect(() => {
    let url = '';
    let gone = false;
    const show = (blob: Blob | null) => {
      if (gone || !blob) return;
      url = URL.createObjectURL(blob);
      setShown(url);
    };
    if (photo) show(photo);
    else if (config && submitted) openPhoto(config, submitted).then(show, () => {});
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [photo, config, submitted]);

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setBusy('사진 준비 중…');
    setError('');
    try {
      setPhoto(await shrink(file));
    } catch (e) {
      setError(e instanceof PhotoError ? e.message : explain(e));
    }
    input.value = '';
    setBusy('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !config) return;
    if (typed && !window.confirm(`${blank ? `비어 있는 문제 ${blank}개는 오답으로 채점돼요. ` : ''}제출하면 바로 채점되고 다시 낼 수 없어요. 제출할까요?`)) return;
    setBusy('제출 중…');
    setError('');
    let path: string | undefined;
    try {
      if (!typed) path = await upload(config, item.id, photo!);
      const {error} = await createClient(config).rpc('family_homework', {
        action: 'submit', payload: {id: item.id, revision: item.revision, ...(typed ? {answers} : {photo: path})},
      });
      if (error) throw error;
    } catch (e) {
      if (path) await discard(config, [path]);
      setError(e instanceof PhotoError ? e.message : explain(e));
      setBusy('');
      return;
    }
    // 학부모 알림(K6)을 보내라고 서버를 깨운다. 실패해도 제출은 이미 끝났다.
    fetch('/api/push', {method: 'POST', keepalive: true}).catch(() => {});
    // 바꿔 낸 경우 예전 사진은 남겨 두지 않는다.
    if (!typed) await discard(config, item.photos);
    // 새 revision이 오면 화면이 이 칸을 새로 그린다.
    router.refresh();
  }

  const blank = item.items.filter(q => !answers[q.no]?.trim()).length;
  const ready = typed ? blank < item.items.length : Boolean(photo);
  return <form className="work" onSubmit={submit}>
    {typed ? <fieldset disabled={locked || Boolean(busy)}>
      <legend>답 입력</legend>
      {item.items.map(q => <label key={q.no}>{q.no}번 {q.type === 'choice' ? '객관식' : '단답형'}
        <input value={answers[q.no] ?? ''} onChange={e => setAnswers({...answers, [q.no]: e.target.value})} autoComplete="off"
          {...(q.type === 'choice' ? {inputMode: 'numeric', maxLength: 1, pattern: '[1-9]', title: '1~9 중 하나', placeholder: '번호'} as const
            : {maxLength: 500, autoCapitalize: 'none', spellCheck: false, placeholder: '답'} as const)}/>
      </label>)}
    </fieldset> : <>
      {shown && <img src={shown} alt={photo ? '새로 고른 풀이 사진' : '제출한 풀이 사진'}/>}
      {!locked && <div className="pick">
        <label className="second">카메라로 찍기<input type="file" accept="image/*" capture="environment" onChange={pick} disabled={Boolean(busy)}/></label>
        <label className="second">앨범에서 고르기<input type="file" accept="image/*" onChange={pick} disabled={Boolean(busy)}/></label>
      </div>}
    </>}
    {error && <p role="alert" className="error">{error}</p>}
    {error && <button type="button" className="plain" disabled={Boolean(busy)} onClick={() => router.refresh()}>숙제 새로 불러오기</button>}
    {item.graded ? <p>채점이 끝나 다시 낼 수 없어요.</p>
      : !item.open ? <p>지금은 제출할 수 없는 숙제예요. 선생님께 물어봐 주세요.</p>
      : <>
        {typed && ready && blank > 0 && <p role="status">비어 있는 문제가 {blank}개 있어요.</p>}
        {typed ? <p>제출하면 바로 채점되고 다시 낼 수 없어요.</p> : item.submitted_at && <p>채점 전까지 다시 낼 수 있어요.</p>}
        <button className="button" disabled={Boolean(busy) || !ready || !config}>{busy || (item.submitted_at ? '다시 제출하기' : '제출하기')}</button>
      </>}
  </form>;
}
