// 화면, 답안, 사진, 데이터는 저장하지 않는다.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

// 푸시 수신 자리. 구독과 발송, 알림별 문구는 K6에서 만든다.
self.addEventListener('push', event => {
  event.waitUntil(self.registration.showNotification('EnM', {body: '새 소식이 있어요.', icon: '/icon-192.png'}));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow('/'));
});
