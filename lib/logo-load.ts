import 'server-only';
import {cache} from 'react';
import {config} from './config';
import {readLogo, type LogoKind} from './logo';
import {loadClaims} from './session';
import {createClient} from './supabase/server';

/** 본인이나 연결된 자녀의 수강 과목에 맞는 로고. 한 요청에서 머리 정보와 화면이 함께 쓴다. */
export const loadLogo = cache(async (): Promise<LogoKind> =>
  config && (await loadClaims()).data ? readLogo(await (await createClient(config)).rpc('family_subjects')) : 'both');
