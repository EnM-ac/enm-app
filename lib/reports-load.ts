import 'server-only';
import {config} from './config';
import type {ChildReports} from './reports';
import {createClient} from './supabase/server';

/** 연결되고 동의한 자녀의 발행된 리포트만 서버 함수가 골라 준다. 실패하면 null. */
export async function loadReports(): Promise<ChildReports[] | null> {
  if (!config) return null;
  const {data, error} = await (await createClient(config)).rpc('family_reports');
  if (!error) return data;
  console.error('리포트 확인 실패', error.code);
  return null;
}
