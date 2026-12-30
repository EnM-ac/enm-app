import 'server-only';
import {isAuthRetryableFetchError} from '@supabase/supabase-js';
import {isRole, type Role} from './access';
import {config} from './config';
import {createClient} from './supabase/server';

export type Session = {state: 'signed-out'} | {state: 'error'} | {state: 'ready'; role: Role};

/** 역할은 요청마다 공유 백엔드에 묻는다. 주소나 브라우저 값으로 정하지 않는다. */
export async function getSession(): Promise<Session> {
  if (!config) return {state: 'signed-out'};
  const client = await createClient(config);
  const {data: {user}, error} = await client.auth.getUser();
  if (error && isAuthRetryableFetchError(error)) return {state: 'error'};
  // 학생은 코드로 들어온 익명 계정이고, 학부모와 선생님은 이메일 인증 계정이다.
  const guest = user?.is_anonymous === true;
  if (!user || (!guest && !user.email_confirmed_at)) return {state: 'signed-out'};
  const role = await client.rpc(guest ? 'family' : 'portals', {action: 'role', payload: {}});
  if (role.error || !isRole(role.data?.role)) {
    console.error('역할 확인 실패', role.error?.code ?? 'unknown role');
    return {state: 'error'};
  }
  // 코드를 넣지 않았거나 연결이 끊긴 익명 계정은 로그인하지 않은 것과 같다.
  if (guest && role.data.role !== 'student') return {state: 'signed-out'};
  return {state: 'ready', role: role.data.role};
}
