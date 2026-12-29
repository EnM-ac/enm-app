export type SetupView = 'install' | 'old' | 'preparing' | 'unsupported' | 'blocked' | 'ready';

/** 아이폰·아이패드의 iOS 버전. 다른 기기면 null. 아이패드는 맥이라고 알리므로 터치 수로 구분한다. */
export function iosVersion(userAgent: string, touchPoints: number): [number, number] | null {
  const found = /(?:iPhone|iPad|iPod).*? OS (\d+)_(\d+)/.exec(userAgent)
    ?? (touchPoints > 1 ? /Macintosh.*Version\/(\d+)\.(\d+)/.exec(userAgent) : null);
  return found && [Number(found[1]), Number(found[2])];
}

/** 이 기기에 보여 줄 안내. 학생에게는 설치 안내만 하고, 설치했으면 아무것도 보이지 않는다. */
export function setupView(at: {
  parent: boolean; installed: boolean; ios: [number, number] | null; key: string; supported: boolean; permission: string;
}): SetupView | null {
  if (!at.parent) return at.installed ? null : 'install';
  if (at.ios && (at.ios[0] < 16 || (at.ios[0] === 16 && at.ios[1] < 4))) return 'old';
  if (!at.installed) return 'install';
  if (!at.key) return 'preparing';
  if (!at.supported) return 'unsupported';
  return at.permission === 'denied' ? 'blocked' : 'ready';
}
