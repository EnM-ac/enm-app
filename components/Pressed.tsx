'use client';
import {useLinkStatus} from 'next/link';

/** 메뉴를 누른 순간부터 새 화면이 올 때까지 그 메뉴에 색을 넣는 표시. Link 안에만 둔다. */
export default function Pressed() {
  return useLinkStatus().pending ? <i data-pressed hidden/> : null;
}
