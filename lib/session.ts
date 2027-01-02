import 'server-only';
import {isAuthRetryableFetchError} from '@supabase/supabase-js';
import {redirect} from 'next/navigation';
import {cache} from 'react';
import {canOpen, isRole, type Area, type Role} from './access';
import {config} from './config';
import {createClient} from './supabase/server';

export type Session = {state: 'signed-out'} | {state: 'error'} | {state: 'ready'; role: Role};

/** 로그인 토큰의 내용. 서명은 서버 안에서 확인하므로 빠르지만, 로그아웃한 기기인지는 getSession이 따로 묻는다. */
export const loadClaims = cache(async () =>
  config ? (await createClient(config)).auth.getClaims() : {data: null, error: null});

/** 역할은 요청마다 공유 백엔드에 묻는다. 주소나 브라우저 값으로 정하지 않는다. */
export const getSession = cache(async (): Promise<Session> => {
  if (!config) return {state: 'signed-out'};
  const client = await createClient(config);
  const {data: token, error: unread} = await loadClaims();
  if (unread && isAuthRetryableFetchError(unread)) return {state: 'error'};
  if (!token) return {state: 'signed-out'};
  // 학생은 코드로 들어온 익명 계정이고, 학부모와 선생님은 이메일 인증 계정이다.
  const guest = token.claims.is_anonymous === true;
  // 계정과 역할을 함께 묻는다. 계정이 유효하지 않으면 역할 답은 쓰지 않는다.
  const [{data: {user}, error}, role] = await Promise.all([
    client.auth.getUser(), client.rpc(guest ? 'family' : 'portals', {action: 'role', payload: {}}),
  ]);
  if (error && isAuthRetryableFetchError(error)) return {state: 'error'};
  if (!user || (!guest && !user.email_confirmed_at)) return {state: 'signed-out'};
  if (role.error || !isRole(role.data?.role)) {
    console.error('역할 확인 실패', role.error?.code ?? 'unknown role');
    return {state: 'error'};
  }
  // 코드를 넣지 않았거나 연결이 끊긴 익명 계정은 로그인하지 않은 것과 같다.
  if (guest && role.data.role !== 'student') return {state: 'signed-out'};
  return {state: 'ready', role: role.data.role};
});

/** 로그인 확인과 화면 자료를 함께 읽는다. 자료는 DB 함수가 스스로 권한을 확인하고, 이 화면을 열 수 없는 역할이면 버린다.
    ?check는 proxy.ts가 곧바로 이 화면으로 되돌려 보내지 않게 한다. */
export async function openRoom<T>(area: Area, load: () => Promise<T>): Promise<T> {
  if (!(await loadClaims()).data) redirect('/?check');
  const data = load();
  data.catch(() => {});
  const session = await getSession();
  if (session.state !== 'ready' || !canOpen(area, session.role)) redirect('/?check');
  return data;
}
