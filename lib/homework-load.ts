import 'server-only';
import {config} from './config';
import type {HomeworkItem, HomeworkTask} from './homework';
import {createClient} from './supabase/server';

async function call(action: 'list' | 'get', payload: object) {
  if (!config) return null;
  const {data, error} = await (await createClient(config)).rpc('family_homework', {action, payload});
  if (!error) return data;
  console.error('숙제 확인 실패', error.code);
  return null;
}

/** 본인 숙제인지는 서버 함수가 확인한다. 실패하면 null. */
export const loadHomework = (): Promise<HomeworkItem[] | null> => call('list', {});
export const loadTask = (id: string): Promise<HomeworkTask[] | null> => call('get', {id});
