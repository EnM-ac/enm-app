import {createClient} from '@supabase/supabase-js';
import webpush from 'web-push';
import {sites} from '@/lib/app';
import {config} from '@/lib/config';
import {readPush} from '@/lib/push-config';
import {deliver, type Target} from '@/lib/push-send';

export const maxDuration = 30;

const reply = (status: number) => new Response(null, {status});

/**
 * DB에 쌓인 알림을 보낸다. 학생 화면이 제출 직후에, DB가 저장 직후에 부른다.
 * 누가 불러도 이미 저장된 일만 보내고, 요청 내용은 읽지 않으며 보낸 결과도 알려 주지 않는다.
 */
export async function POST() {
  const push = readPush(process.env);
  if (!config || !push) return reply(503);
  const client = createClient(config.url, config.key, {auth: {persistSession: false, autoRefreshToken: false}});
  const {data, error} = await client.rpc('family_push_relay', {token: push.token, action: 'take'});
  if (error) {
    console.error('알림 대기열 확인 실패', error.code);
    return reply(502);
  }
  const targets = data as Target[];
  if (!targets.length) return reply(204);

  const vapidDetails = {subject: sites.parent, publicKey: push.publicKey, privateKey: push.privateKey};
  // topic: 꺼져 있던 휴대폰에는 종류마다 마지막 알림 하나만 간다.
  const {sent, gone, failed} = await deliver(targets, ({endpoint, keys, kind}) =>
    webpush.sendNotification({endpoint, keys}, JSON.stringify({kind}), {vapidDetails, topic: kind, TTL: 86400, urgency: 'high', timeout: 5000}));
  if (gone.length) {
    const {error} = await client.rpc('family_push_relay', {token: push.token, action: 'drop', endpoints: gone});
    if (error) console.error('없어진 구독 정리 실패', error.code);
  }
  console.info(`알림 보냄 ${sent}, 실패 ${failed.length}, 정리 ${gone.length}`);
  if (failed.length) console.error('알림 발송 실패', failed.join(', '));
  return reply(204);
}
