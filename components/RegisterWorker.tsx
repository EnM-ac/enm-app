'use client';
import {useEffect} from 'react';

export default function RegisterWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', {scope: '/', updateViaCache: 'none'})
      .catch(error => console.error('서비스 워커 등록 실패', error));
  }, []);
  return null;
}
