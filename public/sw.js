// 화면, 답안, 사진, 데이터는 저장하지 않는다.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

// 서버는 종류만 보낸다. 잠금 화면에 보이므로 이름, 점수, 숙제 내용은 넣지 않는다.
// 열리는 주소도 여기 적힌 앱 안의 화면뿐이다.
const messages = {
  submit: ['자녀가 숙제를 제출했어요', '제출 현황에서 확인해 보세요.', '/parent/status'],
  assign: ['새 숙제가 나왔어요', '제출 현황에서 기한을 확인해 보세요.', '/parent/status'],
  comment: ['선생님 코멘트가 등록됐어요', '제출 현황에서 확인해 보세요.', '/parent/status'],
  notice: ['새 공지가 올라왔어요', '공지에서 확인해 보세요.', '/parent/notices'],
  report: ['새 리포트가 나왔어요', '리포트에서 확인해 보세요.', '/parent/reports'],
};
const messageOf = kind => Object.hasOwn(messages, kind) ? messages[kind] : ['EnM', '새 소식이 있어요.', '/parent/status'];

self.addEventListener('push', event => {
  let kind = '';
  // 내용을 읽지 못해도 알림은 띄운다. 띄우지 않으면 브라우저가 구독을 끊을 수 있다.
  try { kind = String(event.data.json().kind); } catch {}
  const [title, body] = messageOf(kind);
  event.waitUntil(self.registration.showNotification(title, {
    body, icon: '/icon-192.png', tag: kind || 'enm', renotify: true, data: {kind},
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = messageOf(event.notification.data?.kind)[2];
  event.waitUntil((async () => {
    const [open] = await self.clients.matchAll({type: 'window'});
    // 열려 있는 앱이 있으면 그 화면을 옮기고, 안 되면 새로 연다.
    const moved = open && await open.navigate(url).then(page => page?.focus()).catch(() => null);
    if (!moved) await self.clients.openWindow(url);
  })());
});
