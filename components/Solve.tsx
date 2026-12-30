'use client';
import Link from 'next/link';
import {X} from 'lucide-react';
import {useEffect, useRef, useState, type FormEvent} from 'react';
import {useSubmit} from '@/components/useSubmit';
import type {Config} from '@/lib/config';
import type {HomeworkTask} from '@/lib/homework';
import type {Stage} from '@/lib/stage';

const first = ['1', '2', '3', '4', '5'], rest = ['6', '7', '8', '9'];

/** 초등 답 입력 숙제: 한 화면에 한 문제씩 풀고 마지막 확인 화면에서 한 번만 낸다. 정답은 알려 주지 않는다.
    close는 목록 주소, children은 위쪽 숙제 카드다. 앱에 문제 글이 없어 교재의 문제 번호로 안내한다. */
export default function Solve({item, config, stage, close, children}: {
  item: HomeworkTask; config: Config | null; stage: Stage; close: string; children: React.ReactNode;
}) {
  const {busy, error, send, reload} = useSubmit(item, config);
  const [answers, setAnswers] = useState(item.answers);
  const [step, setStep] = useState(0);
  const [more, setMore] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const shown = useRef(0);
  const total = item.items.length;
  const question = item.items[step];
  const answer = question ? answers[question.no] ?? '' : '';
  const blanks = item.items.filter(q => !answers[q.no]?.trim());

  // 문제가 바뀌면 새 제목부터 읽고 보게 한다. 처음 열 때는 그대로 둔다.
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    window.scrollTo(0, 0);
    title.current?.focus({preventScroll: true});
  }, [step]);

  function move(to: number) {
    setMore(false);
    setStep(to);
  }
  function next(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (question) move(step + 1);
    else if (blanks.length < total) send({answers});
  }
  const put = (value: string) => setAnswers({...answers, [question.no]: value});

  return <form className="solve" data-stage={stage} onSubmit={next}>
    <div className="solve-top">
      <Link className="icon" href={close} aria-label="닫고 목록으로" title="닫고 목록으로"><X size={26} aria-hidden="true"/></Link>
      <div className="bar" aria-hidden="true"><i style={{width: `${step / total * 100}%`}}/></div>
      <b>{question ? <><span className="unseen">{total}문제 중 </span>{step + 1}<span aria-hidden="true">/{total}</span><span className="unseen">번째</span></> : '확인'}</b>
    </div>
    {children}
    {(step === 0 || !question) && item.instructions && <p className="solve-note"><b>선생님 안내</b>{item.instructions}</p>}
    {question ? <>
      <div><h1 ref={title} tabIndex={-1}>{question.no}번 답을 {question.type === 'choice' ? '골라' : '써'} 주세요</h1><p>교재의 {question.no}번 문제를 보고 답해요.</p></div>
      {question.type === 'choice' ? <div className="choices" role="group" aria-label={`${question.no}번 답`}>
        {[...first, ...more || rest.includes(answer) ? rest : []].map(value =>
          <button key={value} type="button" aria-pressed={answer === value} onClick={() => put(answer === value ? '' : value)}>{value}</button>)}
        {!more && !rest.includes(answer) && <button type="button" className="others" onClick={() => setMore(true)}>다른 번호</button>}
      </div> : <input key={question.no} aria-label={`${question.no}번 답`} value={answer} onChange={e => put(e.target.value)} maxLength={500} autoComplete="off"
        autoCapitalize="none" spellCheck={false} enterKeyHint="next" placeholder="답"/>}
    </> : <>
      <h1 ref={title} tabIndex={-1}>답을 확인해 주세요</h1>
      {blanks.length > 0 && <p role="status" className="solve-blank">{blanks.length === total ? '아직 답한 문제가 없어요.'
        : `${blanks.map(q => `${q.no}번`).join(', ')}이 비어 있어요. 비운 문제는 오답으로 채점돼요.`}</p>}
      <ul>{item.items.map((q, i) => <li key={q.no}><button type="button" disabled={Boolean(busy)} onClick={() => move(i)}>
        <b>{q.no}번</b><span data-blank={!answers[q.no]?.trim() || undefined}>{answers[q.no]?.trim() || '비어 있어요'}</span><small>고치기</small>
      </button></li>)}</ul>
      <p>제출하면 바로 채점되고 다시 낼 수 없어요.</p>
      {error && <p role="alert" className="error">{error}</p>}
      {error && <button type="button" className="plain" disabled={Boolean(busy)} onClick={reload}>숙제 새로 불러오기</button>}
    </>}
    <div className="solve-foot">
      {step > 0 && <button type="button" className="second" disabled={Boolean(busy)} onClick={() => move(step - 1)}>이전 문제</button>}
      <button className="button" disabled={!question && (Boolean(busy) || !config || blanks.length === total)}>
        {question ? step + 1 < total ? '다음 문제' : '답 확인하기' : busy || '제출하기'}</button>
    </div>
  </form>;
}
