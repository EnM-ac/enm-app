import 'server-only';
import {config} from './config';
import {readGrades, type Grade} from './stage';
import {createClient} from './supabase/server';

/** 본인이나 연결된 자녀의 학년. 읽지 못하면 빈 목록이다. */
export const loadGrades = async (): Promise<Grade[]> =>
  config ? readGrades(await (await createClient(config)).rpc('family_grades')) : [];
