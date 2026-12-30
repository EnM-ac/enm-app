import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {consentForm, consentItemIds, consentVersion} from '../lib/consent';
import {operator} from '../lib/policy';
import {explain, inviteUrl, outsideKakao, parseInvite, showCode, startUrl, studentLoginCode} from '../lib/family';

const invite = {student: 'S01', class: '중2 A&B반', invite: 'a'.repeat(64)};

test('운영실이 만든 초대 링크를 그대로 읽는다', () => {
  const link = new URL(inviteUrl('https://enm.example', invite));
  assert.equal(link.pathname + link.search, '/join');
  assert.deepEqual(parseInvite(link.hash), invite);
});

test('빠지거나 바뀐 초대 링크는 거절한다', () => {
  for (const hash of ['', '#', '#student=S01', `#student=1&class=A&invite=${invite.invite}`,
    `#student=S01&class=%20&invite=${invite.invite}`, '#student=S01&class=A&invite=xyz']) assert.equal(parseInvite(hash), null);
});

test('학생 코드는 띄어쓰기·하이픈·소문자·헷갈리는 글자를 받아 준다', () => {
  assert.equal(studentLoginCode(' abcde-01oil '), 'ABCDE01011');
  assert.equal(studentLoginCode(showCode('0123456789')), '0123456789');
  for (const bad of ['', '12345', 'ABCDE-0123U', '0123456789A']) assert.equal(studentLoginCode(bad), '');
});

test('코드는 서버로 전송되지 않는 # 뒤에만 넣는다', () => {
  const link = new URL(startUrl('https://enm.example', '0123456789'));
  assert.equal(link.pathname + link.search, '/start');
  assert.equal(link.hash, '#code=0123456789');
});

test('카카오톡 안에서만 바깥 브라우저로 여는 버튼을 만든다', () => {
  const url = inviteUrl('https://enm.example', invite);
  const target = outsideKakao('Mozilla/5.0 (Linux; Android 16) KAKAOTALK 26.1.0', url);
  assert.equal(new URL(target!).searchParams.get('url'), url);
  assert.equal(outsideKakao('Mozilla/5.0 (iPhone) Safari/604.1', url), null);
});

test('서버가 직접 쓴 안내만 보여 주고 내부 오류는 숨긴다', () => {
  assert.equal(explain({code: 'P0001', message: '사용할 수 없는 초대 링크예요.'}), '사용할 수 없는 초대 링크예요.');
  assert.doesNotMatch(explain({code: '42P01', message: 'relation private.x does not exist'}), /private/);
  assert.match(explain({code: 'PGRST202'}), /준비 중/);
  assert.match(explain(undefined), /다시 시도/);
});

test('화면을 열기만 해서는 가입이나 로그인이 일어나지 않는다', () => {
  for (const file of ['app/join/JoinForm.tsx', 'app/start/StartForm.tsx']) {
    const [effect] = readFileSync(file, 'utf8').match(/useEffect\([\s\S]*?\n  \}, \[\]\);/) ?? [];
    assert.ok(effect);
    assert.doesNotMatch(effect, /family\(|auth\.|sign/);
  }
});

test('화면과 서버의 동의 버전·필수 항목이 같다', () => {
  const sql = readFileSync('supabase/migrations/20261228110000_k2_family.sql', 'utf8');
  assert.equal(sql.match(/function private\.consent_version\(\)[\s\S]*?select '([^']+)'/)?.[1], consentVersion);
  const items = sql.match(/function private\.consent_items\(\)[\s\S]*?select array\[([^\]]+)\]/)?.[1];
  assert.deepEqual(items?.split(',').map(item => item.trim().replaceAll("'", '')), [...consentItemIds]);
});

test('동의에는 알려야 할 네 가지가 있고 미리 체크하지 않는다', () => {
  const view = readFileSync('components/Consent.tsx', 'utf8');
  for (const title of ['이용 목적', '수집 항목', '보유 기간', '거부할 권리']) assert.match(view, new RegExp(`<dt>${title}</dt>`));
  // 처리방침 4번과 같은 기간이어야 한다.
  for (const file of [view, readFileSync('components/Policy.tsx', 'utf8')]) assert.match(file, /신고기한이 지난 날부터 5년 동안 보관/);
  // 보유 기간에 적은 수납 기록은 수집 항목과 이용 목적에도 있어야 한다.
  assert.match(readFileSync('lib/policy.ts', 'utf8'), /childItems = .*수납 기록/);
  assert.match(readFileSync('lib/policy.ts', 'utf8'), /purpose = .*수강료 수납 관리/);
  assert.doesNotMatch(view, /checked|defaultChecked/i);
});

test('처리방침에 꼭 적어야 할 항목이 있다', () => {
  const view = readFileSync('components/Policy.tsx', 'utf8');
  for (const item of ['처리 목적', '처리하는 항목', '보유 기간과 파기', '법령에 따라 더 보관하는 정보', '국세기본법 제85조의3', '파기 절차', '수강 중에 앱 동의를 철회하면', '파기 방법', '제3자 제공', '처리 위탁', '학생과 보호자의 권리',
    '법정대리인', '쿠키', '안전성 확보 조치', '개인정보 보호 담당', '도움받을 수 있는 기관', '시행일']) assert.match(view, new RegExp(item));
});

test('운영 정보가 비어 있으면 가입이 열리지 않는다', () => {
  assert.equal(consentForm === null, operator === null);
  if (operator) for (const value of Object.values(operator)) assert.ok(value.trim());
});
