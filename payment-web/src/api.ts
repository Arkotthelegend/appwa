import { initializeApp } from '@firebase/app';
import { browserSessionPersistence, initializeAuth } from '@firebase/auth';

function apiOrigin(value: string | undefined) {
  try {
    const url = new URL(value ?? '');
    if (url.origin === value?.replace(/\/$/, '') && (url.protocol === 'https:' ||
      (import.meta.env.DEV && url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))) return url.origin;
  } catch { /* The portal shows a configuration state. */ }
  return undefined;
}

const origin = apiOrigin(import.meta.env.VITE_API_URL);
const firebase = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
export const auth = origin && firebase.apiKey && firebase.projectId && firebase.appId
  ? initializeAuth(initializeApp(firebase), { persistence: browserSessionPersistence }) : null;

const errors: Record<number, string> = {
  400: 'ဖြည့်ထားသော အချက်အလက်များကို စစ်ဆေးပါ။',
  401: 'အကောင့် ပြန်ဝင်ပါ။', 404: 'ဤမှတ်တမ်းကို ဖွင့်၍ မရပါ။',
  409: 'မှတ်တမ်း သို့မဟုတ် အစီအစဉ် ပြောင်းလဲသွားပါသည်။ စာရင်းကို ပြန်ဖွင့်ပါ။',
  413: 'ဖန်သားပြင်ပုံ ဖိုင်အရွယ်အစား ကြီးလွန်းပါသည်။',
  429: 'မကြာခဏ တောင်းဆိုထားပါသည်။ ခဏစောင့်ပြီး ပြန်ကြိုးစားပါ။',
  503: 'ဝန်ဆောင်မှု ခေတ္တ မရနိုင်ပါ။ ခဏစောင့်ပြီး ပြန်ကြိုးစားပါ။',
};
export const networkError = 'ဆာဗာနှင့် ချိတ်ဆက်၍ မရပါ။ ခဏစောင့်ပြီး ပြန်ကြိုးစားပါ။';

export async function request(path: string, body?: unknown, signal?: AbortSignal, publicRead = false) {
  const token = publicRead ? null : await auth?.currentUser?.getIdToken();
  if (!publicRead && !token) throw new Error(errors[401]);
  const multipart = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(origin + '/v1' + path, {
      method: body === undefined ? 'GET' : 'POST', signal: signal ?? AbortSignal.timeout(75_000), cache: 'no-store',
      headers: { ...(token && { Authorization: 'Bearer ' + token }),
        ...(body !== undefined && !multipart && { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : multipart ? body : JSON.stringify(body),
    });
  } catch { throw new Error(networkError); }
  if (!response.ok) throw new Error(errors[response.status] ?? networkError);
  return response;
}

export async function api<T>(...args: Parameters<typeof request>): Promise<T> {
  return (await request(...args)).json() as Promise<T>;
}
