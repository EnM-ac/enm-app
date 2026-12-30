import 'server-only';
import {config} from './config';
import {createClient} from './supabase/server';

export type NoticeItem = {id: string; title: string; subject: 'english' | 'math' | null; published_at: string; children: string[]; body?: string};

/** 받는 사람 확인은 서버 함수가 한다. id를 주면 그 공지 하나만 본문과 함께 온다. 실패하면 null. */
export async function loadNotices(id?: string): Promise<NoticeItem[] | null> {
  if (!config) return null;
  const {data, error} = await (await createClient(config)).rpc('family_notices', id ? {notice: id} : {});
  if (error) {
    console.error('공지 확인 실패', error.code);
    return null;
  }
  return data as NoticeItem[];
}
