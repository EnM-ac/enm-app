export type Config = {url: string; key: string};

/** 값이 없거나 잘못되면 null. 비밀 키를 공개 변수에 잘못 넣은 경우도 쓰지 않는다. */
export function readConfig(url: string | undefined, key: string | undefined): Config | null {
  if (!url || !key || key.startsWith('sb_secret_') || !URL.canParse(url)) return null;
  return {url, key};
}

// NEXT_PUBLIC_ 값은 빌드 때 글자 그대로 바뀌므로 이름을 직접 적어야 한다.
export const config = readConfig(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);
