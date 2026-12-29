import type {Config} from './config';
import {createClient} from './supabase/browser';

function keyBytes(key: string) {
  return Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
}

/** 서버의 공개 키가 바뀌었다면 옛 구독으로는 알림이 오지 않는다. */
export function madeWith(key: string, used: ArrayBuffer | null | undefined): boolean {
  const bytes = keyBytes(key);
  const old = new Uint8Array(used ?? new ArrayBuffer(0));
  return bytes.length === old.length && bytes.every((byte, i) => byte === old[i]);
}

async function call(config: Config, action: string, payload: object) {
  const {data, error} = await createClient(config).rpc('family_push', {action, payload});
  if (error) throw error;
  return data === true;
}

/** 지금 로그인한 계정이 이 기기에서 알림을 받고 있는지 서버에 확인한다. */
export async function pushIsOn(config: Config, key: string): Promise<boolean> {
  if (Notification.permission !== 'granted') return false;
  const worker = await navigator.serviceWorker.getRegistration();
  const device = await worker?.pushManager.getSubscription();
  return Boolean(device && madeWith(key, device.options.applicationServerKey)
    && await call(config, 'status', {endpoint: device.endpoint}));
}

/** 허용을 받은 뒤에만 부른다. */
export async function turnOn(config: Config, key: string) {
  await navigator.serviceWorker.register('/sw.js', {scope: '/', updateViaCache: 'none'});
  const {pushManager} = await navigator.serviceWorker.ready;
  let device = await pushManager.getSubscription();
  if (device && !madeWith(key, device.options.applicationServerKey)) {
    await device.unsubscribe();
    device = null;
  }
  device ??= await pushManager.subscribe({userVisibleOnly: true, applicationServerKey: keyBytes(key)});
  const {endpoint, keys} = device.toJSON();
  await call(config, 'subscribe', {endpoint, keys});
}

export async function turnOff(config: Config) {
  const worker = await navigator.serviceWorker.getRegistration();
  const device = await worker?.pushManager.getSubscription();
  if (!device) return;
  await call(config, 'unsubscribe', {endpoint: device.endpoint});
  await device.unsubscribe();
}
