// Firebase Cloud Messaging (web push). Everything here is a no-op until the
// VITE_FIREBASE_* values are filled in client/.env, so the app runs fine without them.
import { initializeApp } from 'firebase/app';
import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import api from './api';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;

export const pushSupported = Boolean(config.apiKey && vapidKey && 'serviceWorker' in navigator);

let messagingPromise = null;
function getMessagingInstance() {
  if (!pushSupported) return Promise.resolve(null);
  messagingPromise ??= isSupported().then((ok) => (ok ? getMessaging(initializeApp(config)) : null));
  return messagingPromise;
}

/** Ask for permission, get this browser's FCM token and save it on the server. */
export async function enablePushNotifications() {
  try {
    const messaging = await getMessagingInstance();
    if (!messaging) return;
    if ((await Notification.requestPermission()) !== 'granted') return;
    // The service worker can't read Vite env vars, so pass the config in its URL
    const swUrl = `/firebase-messaging-sw.js?config=${encodeURIComponent(JSON.stringify(config))}`;
    await navigator.serviceWorker.register(swUrl);
    // On first registration the worker is still installing; push subscribe fails until it's active
    const registration = await navigator.serviceWorker.ready;
    const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: registration });
    if (token) await api.put('/auth/fcm-token', { token });
  } catch (err) {
    console.warn('Push notifications unavailable:', err.message);
  }
}

/** Subscribe to pushes that arrive while the app tab is open. Returns an unsubscribe function. */
export function onForegroundMessage(callback) {
  let unsubscribe = () => {};
  let cancelled = false;
  getMessagingInstance().then((messaging) => {
    if (messaging && !cancelled) unsubscribe = onMessage(messaging, callback);
  });
  return () => { cancelled = true; unsubscribe(); };
}
