import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import manifest from '../lib/manifest';
import {readConfig} from '../lib/config';

test('manifest가 설치 조건을 갖추고 아이콘 크기가 실제 파일과 같다', () => {
  const m = manifest();
  assert.equal(m.display, 'standalone');
  assert.equal(m.start_url, '/');
  assert.equal(m.scope, '/');
  assert.ok(m.name && m.short_name);
  assert.ok(m.icons?.some(i => i.purpose === 'maskable'));
  for (const size of ['192x192', '512x512']) assert.ok(m.icons?.some(i => i.sizes === size && i.purpose !== 'maskable'));
  for (const icon of m.icons ?? []) {
    const png = readFileSync('public' + icon.src);
    assert.equal(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), icon.sizes);
  }
  assert.equal(readFileSync('public/icon-180.png').readUInt32BE(16), 180);
});

test('서비스 워커는 화면이나 데이터를 저장하지 않는다', () => {
  assert.doesNotMatch(readFileSync('public/sw.js', 'utf8'), /caches|addEventListener\('fetch'/);
});

test('접속 설정이 없거나 잘못되면 연결 안 됨으로 본다', () => {
  assert.equal(readConfig(undefined, undefined), null);
  assert.equal(readConfig('https://x.supabase.co', ''), null);
  assert.equal(readConfig('not a url', 'sb_publishable_x'), null);
  assert.equal(readConfig('https://x.supabase.co', 'sb_secret_x'), null);
  assert.deepEqual(readConfig('https://x.supabase.co', 'sb_publishable_x'), {url: 'https://x.supabase.co', key: 'sb_publishable_x'});
});
