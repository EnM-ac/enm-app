import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {iconPath, isLogo, logoMetadata, logoOf, logos, readLogo, type LogoKind} from '../lib/logo';
import manifest from '../lib/manifest';

test('로고 색은 시안 고친 11-2, 11-5, 11-3과 같다', () => {
  assert.deepEqual(logos, {math: {back: '#ffffff', ink: '#141416'}, english: {back: '#1a5ce6', ink: '#ffffff'}, both: {back: '#1b2a5e', ink: '#ffffff'}});
});

test('한 과목이면 그 과목, 두 과목이거나 모르면 11-3이다', () => {
  assert.equal(logoOf(['math']), 'math');
  assert.equal(logoOf(['english']), 'english');
  for (const value of [['english', 'math'], [], ['science'], null, undefined, 'math', {math: true}]) assert.equal(logoOf(value), 'both');
});

test('과목 함수가 없거나 실패해도 11-3으로 연다', () => {
  assert.equal(readLogo({data: ['math'], error: null}), 'math');
  assert.equal(readLogo({data: null, error: {code: 'PGRST202'}}), 'both');
});

test('설치 정보와 아이콘은 과목별 파일을 가리키고 앱 id는 같다', () => {
  assert.equal(logoMetadata('both').manifest, '/manifest.webmanifest');
  assert.equal(logoMetadata('math').manifest, '/manifest.webmanifest?logo=math');
  for (const kind of Object.keys(logos) as LogoKind[]) {
    const m = manifest(kind);
    assert.equal(m.id, manifest().id);
    for (const icon of m.icons ?? []) {
      const png = readFileSync('public' + icon.src);
      assert.equal(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), icon.sizes);
    }
    assert.equal(readFileSync('public' + iconPath(kind, '180')).readUInt32BE(16), 180);
  }
});

test('주소로 받은 로고 이름은 아는 것만 쓴다', () => {
  for (const value of ['toString', '__proto__', '', null, 'science']) assert.equal(isLogo(value), false);
  assert.equal(isLogo('english'), true);
});
