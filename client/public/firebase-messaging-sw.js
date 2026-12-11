/* Background push handler for Firebase Cloud Messaging.
   The Firebase config arrives in this script's URL (?config=...) — see src/firebase.js.
   The server sends data-only messages { title, body, link }, so this worker shows them
   and opens `link` when the notification is clicked. */
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

const config = JSON.parse(new URL(self.location).searchParams.get('config') || '{}');

if (config.apiKey) {
  firebase.initializeApp(config);
  firebase.messaging().onBackgroundMessage((payload) => {
    const { title = 'Apna Mohalla Connect', body = '', link = '/' } = payload.data || {};
    self.registration.showNotification(title, {
      body,
      icon: '/icon.svg',
      badge: '/icon.svg',
      data: { link },
    });
  });
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.link || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const tabs = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const tab = tabs.find((t) => new URL(t.url).origin === self.location.origin);
    if (tab) {
      await tab.focus();
      return tab.navigate(url).catch(() => clients.openWindow(url));
    }
    return clients.openWindow(url);
  })());
});
