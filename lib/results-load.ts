import 'server-only';
import {config} from './config';
import type {ResultItem, ResultTask} from './results';
import {createClient} from './supabase/server';

async function call(args: {result?: string}) {
  if (!config) return null;
  const {data, error} = await (await createClient(config)).rpc('family_results', args);
  if (!error) return data;
  console.error('결과 확인 실패', error.code);
  return null;
}

/** 본인이나 연결된 자녀의 결과인지는 서버 함수가 확인한다. 실패하면 null. */
export const loadResults = (): Promise<ResultItem[] | null> => call({});
export const loadResult = (id: string): Promise<ResultTask[] | null> => call({result: id});
