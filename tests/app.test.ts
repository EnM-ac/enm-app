import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {firstStop, moveTo, nameOf, readApp, siteOf, sites, type AppKind} from '../lib/app';

const {student, parent, office} = sites;
const here = 'https://preview.example';

test('앱 구분 값은 아는 세 가지만 읽는다', () => {
  for (const kind of ['student', 'parent', 'office']) assert.equal(readApp(kind), kind);
  for (const value of [undefined, '', 'Student', 'toString', '__proto__']) assert.equal(readApp(value), null);
});

test('나누기 전에는 어느 화면도 옮기지 않고 지금 주소를 쓴다', () => {
  for (const path of ['/', '/login', '/start', '/join', '/family', '/student/homework', '/parent/status', '/office']) assert.equal(moveTo(path, null), null);
  assert.equal(siteOf('student', here, null), here);
});

test('다른 앱의 화면은 그 앱 주소로 보낸다', () => {
  const table: [AppKind, string, string | null][] = [
    ['student', '/', null], ['student', '/start', null], ['student', '/student/homework', null],
    ['student', '/login', '/start'], ['student', '/join', parent + '/join'], ['student', '/family', parent + '/family'],
    ['student', '/parent/status', parent + '/parent/status'], ['student', '/office/login', office + '/office/login'],
    ['parent', '/', null], ['parent', '/login', null], ['parent', '/join', null], ['parent', '/family', null], ['parent', '/parent/reports', null],
    ['parent', '/start', student + '/start'], ['parent', '/student/results/x', student + '/student/results/x'], ['parent', '/office', office + '/office'],
    ['office', '/', '/office'], ['office', '/office', null], ['office', '/office/login', null],
    ['office', '/login', parent + '/login'], ['office', '/join', parent + '/join'], ['office', '/start', student + '/start'],
    ['office', '/student/homework', student + '/student/homework'], ['office', '/parent/status', parent + '/parent/status'],
  ];
  for (const [app, path, want] of table) assert.equal(moveTo(path, app), want, `${app} ${path}`);
});

test('함께 쓰는 주소와 모르는 주소는 옮기지 않는다', () => {
  for (const app of ['student', 'parent', 'office'] as const)
    for (const path of ['/privacy', '/auth/signout', '/auth/keep', '/api/push', '/preview/parent/status', '/constructor', '//example.com', '/students']) {
      if (app === 'office' && path.startsWith('//')) continue;
      assert.equal(moveTo(path, app), null, `${app} ${path}`);
    }
});

test('옮긴 주소는 한 번에 멈춘다', () => {
  const kindOf = (url: string) => (Object.keys(sites) as AppKind[]).find(kind => sites[kind] === new URL(url).origin)!;
  for (const app of ['student', 'parent', 'office'] as const)
    for (const path of ['/', '/login', '/start', '/join', '/family', '/student/homework', '/parent/status', '/office', '/office/login']) {
      const next = moveTo(path, app);
      if (!next) continue;
      const url = new URL(next, sites[app]);
      assert.equal(moveTo(url.pathname, kindOf(url.href)), null, `${app} ${path}`);
    }
});

test('학생 링크는 학생 앱, 초대 링크는 학부모 앱 주소로 만든다', () => {
  assert.equal(siteOf('student', here, 'office'), student);
  assert.equal(siteOf('parent', here, 'office'), parent);
  assert.equal(siteOf('student', here, 'parent'), student);
  // 미리보기 배포에서는 같은 앱의 링크가 미리보기 주소에 머문다.
  assert.equal(siteOf('student', here, 'student'), here);
});

test('두 앱은 홈 화면 이름이 다르다', () => {
  assert.equal(nameOf('student').short, 'EnM 학생');
  assert.equal(nameOf('parent').short, 'EnM 학부모');
  assert.equal(nameOf(null).name, 'EnM 학생·학부모');
});

test('DB가 부르는 알림 주소는 학부모 앱이다', () => {
  assert.match(readFileSync('supabase/schedule/k6_push_on.sql', 'utf8'), new RegExp(`'${parent}/api/push'`));
});

test('첫 주소는 로그인 종류가 앱과 맞을 때만 바로 보내고, 애매하면 첫 화면에 맡긴다', () => {
  assert.equal(firstStop('guest', 'student'), '/student/homework');
  assert.equal(firstStop('none', 'student'), '/start');
  assert.equal(firstStop('account', 'parent'), '/parent/status');
  assert.equal(firstStop('none', 'parent'), '/login');
  assert.equal(firstStop('account', 'student'), null);
  assert.equal(firstStop('guest', 'parent'), null);
  for (const app of ['student', 'parent'] as const) assert.equal(firstStop('unknown', app), null);
  for (const signed of ['guest', 'account', 'none', 'unknown'] as const)
    for (const app of ['office', null] as const) assert.equal(firstStop(signed, app), null);
});
