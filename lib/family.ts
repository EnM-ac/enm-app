import {createClient} from './supabase/browser';
import type {Config} from './config';

/** 초대 링크 형식은 운영실(S3)이 정한다: /join#student=S01&class=…&invite=… */
export type Invite = {student: string; class: string; invite: string};
export type Child = {
  id: string; code: string; class_name: string; nickname: string; consented: boolean; login_code: string | null;
};

export function parseInvite(hash: string): Invite | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const value = {student: params.get('student') ?? '', class: params.get('class') ?? '', invite: params.get('invite') ?? ''};
  return /^S[0-9]{2,4}$/.test(value.student) && value.class.trim() && /^[0-9a-f]{64}$/.test(value.invite) ? value : null;
}

export function inviteUrl(origin: string, invite: Invite): string {
  return `${origin}/join#${new URLSearchParams(invite)}`;
}

/** 헷갈리는 글자(O·I·L)는 숫자로 읽는다. 10자가 아니거나 없는 글자가 있으면 빈 값. */
export function studentLoginCode(input: string): string {
  const value = input.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return /^[0-9A-HJKMNP-TV-Z]{10}$/.test(value) ? value : '';
}

export function showCode(code: string): string {
  return `${code.slice(0, 5)}-${code.slice(5)}`;
}

export function startUrl(origin: string, code: string): string {
  return `${origin}/start#code=${code}`;
}

/** 카카오톡 안에서 연 화면이면 바깥 브라우저로 여는 주소. */
export function outsideKakao(userAgent: string, url: string): string | null {
  return /KAKAOTALK/i.test(userAgent) ? `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}` : null;
}

/** 서버 함수가 직접 쓴 안내(P0001)만 그대로 보여 준다. */
export function explain(error: unknown): string {
  const {code, message} = (error ?? {}) as {code?: string; message?: string};
  if (code === 'P0001' && message) return message;
  if (code === 'PGRST202') return '아직 준비 중인 기능이에요. 선생님께 문의해 주세요.';
  if (code === 'anonymous_provider_disabled') return '학생 코드 로그인이 아직 열리지 않았어요. 선생님께 문의해 주세요.';
  if (code === 'over_request_rate_limit') return '잠시 후 다시 시도해 주세요.';
  if (code === 'over_email_send_rate_limit') return '인증 메일을 보내지 못했어요. 잠시 후 다시 시도해 주세요.';
  if (code === 'invalid_credentials') return '이메일 또는 비밀번호를 확인해 주세요.';
  if (code === 'email_not_confirmed') return '이메일 인증을 먼저 완료해 주세요.';
  if (code === 'user_already_exists' || code === 'email_exists') return '이미 가입한 이메일이에요. 로그인으로 연결해 주세요.';
  if (code === 'weak_password') return '더 긴 비밀번호를 사용해 주세요.';
  return '처리하지 못했어요. 연결 상태를 확인하고 다시 시도해 주세요.';
}

export async function family<T>(config: Config, action: string, payload: object = {}): Promise<T> {
  const {data, error} = await createClient(config).rpc('family', {action, payload});
  if (error) throw error;
  return data as T;
}

/** Safari는 스크립트가 만든 쿠키를 7일 뒤 지울 수 있어 서버가 같은 쿠키를 다시 내려 준다. */
export async function keepSignedIn() {
  await fetch('/auth/keep', {method: 'POST'}).catch(() => {});
}
