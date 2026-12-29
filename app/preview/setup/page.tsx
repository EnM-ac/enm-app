import {notFound} from 'next/navigation';
import {SetupCard} from '@/components/AppSetup';

export const dynamic = 'force-dynamic';

/** PR 검수용 견본. 기기와 관계없이 안내를 모두 보여 준다. 버튼은 꺼져 있고 운영 배포에서는 404다. */
export default function PreviewSetup() {
  if (process.env.VERCEL_ENV === 'production') notFound();
  return <div className="room" data-area="parent">
    <header><strong>설치·알림 안내</strong></header>
    <p className="sample">화면 확인용 견본이에요. 실제로는 기기에 맞는 것 하나만 보여요.</p>
    <main>
      {([['학생: 설치 전', <SetupCard view="install" parent={false} full/>],
        ['학부모: 설치 전', <SetupCard view="install" full/>],
        ['설치한 앱: 알림 켜기 전', <SetupCard view="ready"/>],
        ['설치한 앱: 알림 켠 뒤(자녀 관리에서만)', <SetupCard view="ready" on full/>],
        ['알림을 거절함', <SetupCard view="blocked" full/>],
        ['iOS 16.4 미만', <SetupCard view="old" full/>],
        ['알림을 지원하지 않는 기기', <SetupCard view="unsupported" full/>],
        ['서버에 알림 키가 없음(자녀 관리에서만)', <SetupCard view="preparing" full/>],
      ] as const).map(([name, card]) => <div key={name}><p>{name}</p>{card}</div>)}
    </main>
  </div>;
}
