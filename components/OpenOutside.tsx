'use client';
import {useEffect, useState} from 'react';
import {outsideKakao} from '@/lib/family';

/** 카카오톡 안에서 로그인하면 홈 화면 앱에는 로그인이 이어지지 않아 바깥 브라우저를 권한다. */
export default function OpenOutside({url}: {url?: string}) {
  const [target, setTarget] = useState<string | null>(null);
  useEffect(() => setTarget(outsideKakao(navigator.userAgent, url ?? window.location.href)), [url]);
  if (!target) return null;
  return <div className="outside">
    <p>카카오톡 안에서는 앱 설치와 로그인 유지가 되지 않을 수 있어요.</p>
    <a className="button" href={target}>Chrome·Safari로 열기</a>
  </div>;
}
