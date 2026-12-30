import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {iosVersion, setupView} from '../lib/device';
import {madeWith} from '../lib/push';
import {readPush} from '../lib/push-config';
import {deliver, type Target} from '../lib/push-send';

const target = (name: string, kind = 'submit'): Target => ({endpoint: `https://fcm.googleapis.com/${name}`, keys: {p256dh: 'p', auth: 'a'}, kind});
const fail = (statusCode?: number) => Object.assign(new Error('x'), {statusCode});

test('만료된 구독만 정리 대상으로 돌려주고 다른 기기는 계속 보낸다', async () => {
  const tries: Record<string, number> = {};
  const report = await deliver([target('ok'), target('gone'), target('gone', 'notice'), target('missing'), target('bad'), target('busy'), target('down')], async ({endpoint}) => {
    const name = endpoint.split('/').pop()!;
    tries[name] = (tries[name] ?? 0) + 1;
    if (name === 'gone') throw fail(410);
    if (name === 'missing') throw fail(404);
    if (name === 'bad') throw fail(403);
    if (name === 'busy' && tries.busy === 1) throw fail(429);
    if (name === 'down') throw fail();
  }, 0);
  assert.equal(report.sent, 2);
  assert.deepEqual(report.gone.sort(), [target('gone').endpoint, target('missing').endpoint]);
  assert.deepEqual(report.failed.sort(), ['submit 403', 'submit 보내지 못함']);
  assert.deepEqual(tries, {ok: 1, gone: 2, missing: 1, bad: 1, busy: 2, down: 2});
});

test('알림 키는 세 값이 모두 맞을 때만 쓴다', () => {
  const env = {FAMILY_VAPID_PUBLIC: 'B'.repeat(87), FAMILY_VAPID_PRIVATE: 'a'.repeat(43), FAMILY_PUSH_TOKEN: 't'.repeat(43)};
  assert.ok(readPush(env));
  for (const name of Object.keys(env)) {
    assert.equal(readPush({...env, [name]: ''}), null);
    assert.equal(readPush({...env, [name]: undefined}), null);
  }
  assert.equal(readPush({...env, FAMILY_VAPID_PUBLIC: env.FAMILY_VAPID_PRIVATE}), null);
});

test('구독을 만든 키가 지금 키와 같은지 본다', () => {
  const key = Buffer.from([4, 251, 255, 1]).toString('base64url');
  assert.equal(madeWith(key, new Uint8Array([4, 251, 255, 1]).buffer), true);
  assert.equal(madeWith(key, new Uint8Array([4, 251, 255, 2]).buffer), false);
  assert.equal(madeWith(key, null), false);
});

const iphone = (os: string) => `Mozilla/5.0 (iPhone; CPU iPhone OS ${os} like Mac OS X) AppleWebKit/605.1.15`;
const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.3 Safari/605.1.15';

test('iOS 버전을 읽고 맥과 아이패드를 구분한다', () => {
  assert.deepEqual(iosVersion(iphone('16_3_1'), 5), [16, 3]);
  assert.deepEqual(iosVersion(mac, 5), [16, 3]);
  assert.equal(iosVersion(mac, 0), null);
  assert.equal(iosVersion('Mozilla/5.0 (Linux; Android 14; SM-S921N) Chrome/130.0', 5), null);
});

test('기기 상태에 맞는 안내 하나만 고른다', () => {
  const app = {parent: true, installed: true, ios: null, key: 'k', supported: true, permission: 'default'} as const;
  assert.equal(setupView(app), 'ready');
  assert.equal(setupView({...app, installed: false}), 'install');
  assert.equal(setupView({...app, permission: 'denied'}), 'blocked');
  assert.equal(setupView({...app, supported: false}), 'unsupported');
  assert.equal(setupView({...app, key: ''}), 'preparing');
  assert.equal(setupView({...app, ios: [16, 3]}), 'old');
  assert.equal(setupView({...app, ios: [16, 4]}), 'ready');
  assert.equal(setupView({...app, ios: [16, 3], installed: false}), 'old');
  // 학생에게는 알림을 묻지 않는다.
  assert.equal(setupView({...app, parent: false}), null);
  assert.equal(setupView({...app, parent: false, installed: false}), 'install');
});

function worker(windows: {navigate: (url: string) => Promise<unknown>}[] = []) {
  const on: Record<string, (event: object) => void> = {};
  const shown: {title: string; body: string; tag: string; data: object}[] = [];
  const opened: string[] = [];
  vm.runInNewContext(readFileSync('public/sw.js', 'utf8'), {self: {
    addEventListener: (name: string, run: (event: object) => void) => { on[name] = run; },
    registration: {showNotification: async (title: string, options: object) => { shown.push({title, ...options} as never); }},
    clients: {matchAll: async () => windows, openWindow: async (url: string) => { opened.push(url); }},
  }});
  const fire = async (name: string, event: object) => {
    let work: unknown;
    on[name]({...event, waitUntil: (promise: unknown) => { work = promise; }});
    await work;
  };
  return {
    shown, opened,
    push: (json: () => unknown) => fire('push', {data: {json}}),
    click: (kind: unknown) => fire('notificationclick', {notification: {close() {}, data: {kind}}}),
  };
}

test('알림은 정해진 문구만 보이고 서버가 보낸 글과 주소는 쓰지 않는다', async () => {
  const app = worker();
  for (const kind of ['submit', 'assign', 'comment', 'notice', 'report']) await app.push(() => ({kind, title: '테스트학생1 100점', url: 'https://example.com'}));
  assert.equal(new Set(app.shown.map(item => item.title)).size, 5);
  assert.doesNotMatch(JSON.stringify(app.shown), /테스트학생1|100점|example/);
});

test('내용을 읽지 못해도 알림을 띄운다', async () => {
  const app = worker();
  await app.push(() => { throw new Error('x'); });
  await app.push(() => null);
  await app.push(() => ({kind: 'constructor'}));
  assert.deepEqual(app.shown.map(item => item.title), ['EnM', 'EnM', 'EnM']);
});

test('알림을 누르면 앱 안의 정해진 화면만 연다', async () => {
  const app = worker();
  for (const kind of ['submit', 'assign', 'comment', 'notice', 'report', 'https://example.com', '__proto__', undefined]) await app.click(kind);
  assert.deepEqual(app.opened, ['/parent/status', '/parent/status', '/parent/status', '/parent/notices', '/parent/reports', '/parent/status', '/parent/status', '/parent/status']);
});

test('열려 있는 앱이 있으면 그 화면을 옮기고, 안 되면 새로 연다', async () => {
  const moved: string[] = [];
  const open = worker([{navigate: async url => { moved.push(url); return {focus: async () => ({})}; }}]);
  await open.click('report');
  assert.deepEqual([moved, open.opened], [['/parent/reports'], []]);
  const stuck = worker([{navigate: async () => { throw new Error('x'); }}]);
  await stuck.click('notice');
  assert.deepEqual(stuck.opened, ['/parent/notices']);
});
