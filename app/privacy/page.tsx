import type {Metadata} from 'next';
import Link from 'next/link';
import Policy from '@/components/Policy';
import {consentVersion} from '@/lib/consent';
import {operator} from '@/lib/policy';

export const metadata: Metadata = {title: '개인정보 처리방침 | EnM'};

/** 로그인 없이 열린다. 운영 정보가 정해지기 전에는 운영 주소에 초안을 내보이지 않는다. */
export default function PrivacyPage() {
  const hidden = !operator && process.env.VERCEL_ENV === 'production';
  return <div className="room">
    <header><strong>개인정보 처리방침</strong><Link className="plain back" href="/">돌아가기</Link></header>
    {!operator && !hidden && <p className="sample">초안이에요. 운영자와 문의처, 보유 기간이 정해지면 게시해요.</p>}
    <main>{hidden ? <p className="empty">처리방침을 준비하고 있어요.</p>
      : <><Policy operator={operator}/><p>버전 {consentVersion}</p></>}</main>
  </div>;
}
