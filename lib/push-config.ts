export type Push = {publicKey: string; privateKey: string; token: string};

/** 세 값이 모두 있고 형식이 맞을 때만 알림을 쓴다. 하나라도 잘못되면 null. */
export function readPush(env: Record<string, string | undefined>): Push | null {
  const publicKey = env.FAMILY_VAPID_PUBLIC?.trim() ?? '';
  const privateKey = env.FAMILY_VAPID_PRIVATE?.trim() ?? '';
  const token = env.FAMILY_PUSH_TOKEN?.trim() ?? '';
  return /^[\w-]{87}$/.test(publicKey) && /^[\w-]{43}$/.test(privateKey) && token.length >= 32
    ? {publicKey, privateKey, token} : null;
}

/** 화면에 내려도 되는 공개 키. 알림을 쓸 수 없으면 빈 값. */
export function pushKey(): string {
  return readPush(process.env)?.publicKey ?? '';
}
