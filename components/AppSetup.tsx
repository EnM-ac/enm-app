'use client';
import Link from 'next/link';
import {useEffect, useState} from 'react';
import InstallGuide from '@/components/InstallGuide';
import type {Config} from '@/lib/config';
import {iosVersion, setupView, type SetupView} from '@/lib/device';
import {explain} from '@/lib/family';
import {pushIsOn, turnOff, turnOn} from '@/lib/push';

/** 안내 카드. on은 이 기기에서 알림이 켜져 있는지, full은 켠 뒤에도 보여 줄지다. */
export function SetupCard({view, on = false, full = false, parent = true, busy = false, error = '', onToggle}: {
  view: SetupView; on?: boolean; full?: boolean; parent?: boolean; busy?: boolean; error?: string; onToggle?: () => void;
}) {
  if (view === 'install') return <InstallGuide open={full} parent={parent}/>;
  if (view === 'ready' && on) return full ? <section className="setup" aria-label="알림">
    <b>이 기기에서 알림을 받고 있어요</b>
    <p>숙제 출제와 제출, 선생님 코멘트, 공지, 리포트를 알려 드려요.</p>
    <button className="plain" disabled={busy || !onToggle} onClick={onToggle}>알림 끄기</button>
    {error && <p role="alert" className="error">{error}</p>}
  </section> : null;
  if (view === 'preparing' && !full) return null;
  const statusLink = full && <Link className="plain" href="/parent/status">제출 현황 보기</Link>;
  return <section className="setup" aria-label="알림">
    {view === 'old' && <>
      <b>이 아이폰에서는 알림을 받을 수 없어요</b>
      <p>iOS 16.4 이상이 필요해요. 업데이트하기 전에는 제출 현황에서 확인해 주세요.</p>
      {statusLink}
    </>}
    {view === 'unsupported' && <>
      <b>이 기기에서는 알림을 받을 수 없어요</b>
      <p>숙제를 냈는지는 제출 현황에서 확인해 주세요.</p>
      {statusLink}
    </>}
    {view === 'preparing' && <>
      <b>알림은 아직 준비 중이에요</b>
      <p>숙제를 냈는지는 제출 현황에서 확인해 주세요.</p>
      {statusLink}
    </>}
    {view === 'blocked' && <>
      <b>알림이 꺼져 있어요</b>
      <p>휴대폰 설정의 알림에서 EnM을 허용한 뒤 앱을 다시 열어 주세요. 그동안에는 제출 현황에서 확인할 수 있어요.</p>
      {statusLink}
    </>}
    {view === 'ready' && <>
      <b>자녀가 숙제를 내면 바로 알려 드려요</b>
      <p>새 숙제, 선생님 코멘트, 공지, 리포트도 알려 드려요. 알림에는 자녀 이름과 점수가 나오지 않아요.</p>
      <button className="button" disabled={busy || !onToggle} onClick={onToggle}>{busy ? '켜는 중…' : '알림 켜기'}</button>
      {error && <p role="alert" className="error">{error}</p>}
    </>}
  </section>;
}

/** 설치 안내는 모두에게, 알림은 학부모에게만 보인다. */
export default function AppSetup({parent, pushKey, config, full = false}: {
  parent: boolean; pushKey: string; config: Config; full?: boolean;
}) {
  const [view, setView] = useState<SetupView | null>(null);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let gone = false;
    const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    const next = setupView({
      parent, key: pushKey, supported,
      installed: window.matchMedia('(display-mode: standalone)').matches || (navigator as {standalone?: boolean}).standalone === true,
      ios: iosVersion(navigator.userAgent, navigator.maxTouchPoints),
      permission: supported ? Notification.permission : 'default',
    });
    // 켜져 있는지 확인한 뒤에 그려서, 이미 켠 사람에게 버튼이 잠깐 보이지 않게 한다.
    (next === 'ready' ? pushIsOn(config, pushKey).catch(() => false) : Promise.resolve(false)).then(value => {
      if (gone) return;
      setOn(value);
      setView(next);
    });
    return () => { gone = true; };
  }, [parent, pushKey, config]);

  async function toggle() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (on) {
        await turnOff(config);
        setOn(false);
      } else {
        // 아이폰은 누른 직후에만 허용 창을 띄울 수 있어 다른 일보다 먼저 묻는다.
        const permission = await Notification.requestPermission();
        if (permission === 'granted') {
          await turnOn(config, pushKey);
          setOn(true);
        } else if (permission === 'denied') setView('blocked');
      }
    } catch (e) {
      setError(explain(e));
    }
    setBusy(false);
  }

  return view && <SetupCard view={view} on={on} full={full} parent={parent} busy={busy} error={error} onToggle={toggle}/>;
}
