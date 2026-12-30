import 'server-only';
import {config} from './config';
import type {Grade} from './stage';
import {createClient} from './supabase/server';

/** 본인이나 연결된 자녀의 학년. 화면 모양에만 쓰므로 실패해도 빈 목록으로 두고 중학생 화면을 보여 준다. */
export async function loadGrades(): Promise<Grade[]> {
  if (!config) return [];
  const {data, error} = await (await createClient(config)).rpc('family_grades');
  // PGRST202는 K11 마이그레이션을 아직 적용하지 않은 DB다. 예정된 상태라 기록하지 않는다.
  if (error && error.code !== 'PGRST202') console.error('학년 확인 실패', error.code);
  return Array.isArray(data) ? data : [];
}
