import {useRef, useState, type FormEvent, type ReactNode} from 'react';
import type {OfficeProps} from '@/lib/office/model';

type Props = Pick<OfficeProps, 'run'|'busy'> & {
  action: string;
  submit: string;
  payload: (fields: Record<string,string>) => Record<string,unknown>;
  children: ReactNode;
  close?: () => void;
  disabled?: boolean;
  danger?: boolean;
};

/** Keep inputs and the original revision intact if the request fails. */
export function Editor({run,busy,action,submit,payload,children,close,disabled,danger}: Props) {
  const pending = useRef(false);
  const [error,setError] = useState('');
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending.current || busy || disabled) return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(Array.from(new FormData(form), ([k,v]) => [k,String(v).trim()]));
    setError('');
    pending.current = true;
    try {
      await run(action, payload(fields));
      close?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : '입력한 내용을 다시 확인해 주세요.');
    } finally {
      pending.current = false;
    }
  };
  return <form className="stack" onSubmit={save}>
    {children}
    {error && <p className="error" role="alert">{error}</p>}
    <div className="row">
      <button className={danger ? 'danger' : 'primary'} type="submit" disabled={busy || disabled}>{submit}</button>
      {close && <button className="secondary" type="button" disabled={busy} onClick={close}>취소</button>}
    </div>
  </form>;
}

export function Options({labels}: {labels: Record<string,string>}) {
  return Object.entries(labels).map(([value,label]) => <option key={value} value={value}>{label}</option>);
}

export function Segments({labels, value, onChange}: {
  labels: Record<string,string>; value: string; onChange: (value:string)=>void;
}) {
  return <div className="segmented">
    {Object.entries(labels).map(([key,label]) =>
      <button type="button" key={key} aria-pressed={value===key} onClick={()=>onChange(key)}>{label}</button>)}
  </div>;
}
