import {notFound} from 'next/navigation';
import Card from '@/components/Card';
import Consent from '@/components/Consent';

export const dynamic = 'force-dynamic';

/** 동의 화면 검수용 견본. 저장되지 않으며 운영 배포에서는 404다. */
export default function PreviewConsent() {
  if (process.env.VERCEL_ENV === 'production') notFound();
  return <Card title="학부모 가입">
    <p className="sample">화면 확인용 견본이에요. 보유 기간은 가짜 값이고 저장되지 않아요.</p>
    <form><Consent operator={{name: '견본', contact: '견본', retention: '(견본) 정한 기간까지', effective: '견본'}}/></form>
  </Card>;
}
