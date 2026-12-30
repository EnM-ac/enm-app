/** 과목별 로고. 모양은 같고 색만 다르다(시안 고친 11-2, 11-5, 11-3). */
export const logos = {
  math: {back: '#ffffff', ink: '#141416'},
  english: {back: '#1a5ce6', ink: '#ffffff'},
  both: {back: '#1b2a5e', ink: '#ffffff'},
};
export type LogoKind = keyof typeof logos;

/** viewBox 0 0 1000 1000 안의 E, n, M. */
export const letters = [
  'M142 300H330A30 30 0 0 1 360 330V368A30 30 0 0 1 330 398H262A23 23 0 0 0 262 444H318A30 30 0 0 1 348 474V526A30 30 0 0 1 318 556H262A23 23 0 0 0 262 602H330A30 30 0 0 1 360 632V670A30 30 0 0 1 330 700H142A30 30 0 0 1 112 670V330A30 30 0 0 1 142 300z',
  'M414 400H506C580 400 612 440 612 508V670A30 30 0 0 1 582 700H550A30 30 0 0 1 520 670V526A22 22 0 0 0 476 526V670A30 30 0 0 1 446 700H414A30 30 0 0 1 384 670V430A30 30 0 0 1 414 400z',
  'M666 300H704C720 300 730 307 736 320L762 382 788 320C794 307 804 300 820 300H858A30 30 0 0 1 888 330V670A30 30 0 0 1 858 700H824A30 30 0 0 1 794 670V540L774 584C769 594 755 594 750 584L730 540V670A30 30 0 0 1 700 700H666A30 30 0 0 1 636 670V330A30 30 0 0 1 666 300z',
];

export function isLogo(value: unknown): value is LogoKind {
  return typeof value === 'string' && Object.hasOwn(logos, value);
}

/** 한 과목만 들으면 그 과목, 두 과목이거나 자녀끼리 다르거나 모르면 both(11-3)다. */
export function logoOf(subjects: unknown): LogoKind {
  const known = new Set(Array.isArray(subjects) ? subjects.filter(s => s === 'math' || s === 'english') : []);
  return known.size === 1 ? [...known][0] : 'both';
}

/** 과목 함수의 답을 읽는다. 로고만 고르므로 실패해도 화면은 11-3으로 열린다.
    PGRST202는 K12 마이그레이션을 아직 적용하지 않은 DB다. 예정된 상태라 기록하지 않는다. */
export function readLogo({data, error}: {data: unknown; error: {code?: string} | null}): LogoKind {
  if (error && error.code !== 'PGRST202') console.error('과목 확인 실패', error.code);
  return error ? 'both' : logoOf(data);
}

/** 설치 아이콘 파일. both는 예전부터 쓰던 이름을 그대로 쓴다. */
export const iconPath = (kind: LogoKind, name: '180' | '192' | '512' | 'maskable-512') =>
  `/icon-${kind === 'both' ? '' : kind + '-'}${name}.png`;

/** 화면 머리에 넣는 아이콘과 설치 정보. 설치 정보는 쿠키 없이 받아 가므로 로고를 주소로 넘긴다. */
export const logoMetadata = (kind: LogoKind) => ({
  manifest: '/manifest.webmanifest' + (kind === 'both' ? '' : `?logo=${kind}`),
  icons: {icon: iconPath(kind, '192'), apple: iconPath(kind, '180')},
});
