import 'server-only';
import {config} from './config';
import type {ChildStatus} from './status';
import {createClient} from './supabase/server';

/** 연결되고 동의한 자녀만 서버 함수가 골라 준다. 실패하면 null. */
export async function loadStatus(): Promise<ChildStatus[] | null> {
  if (!config) return null;
  const {data, error} = await (await createClient(config)).rpc('family_status');
  if (!error) return data;
  console.error('제출 현황 확인 실패', error.code);
  return null;
}
