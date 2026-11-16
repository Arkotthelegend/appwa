export function validateHostingEnv(env: Record<string, string | undefined>) {
  const mandatory = ['VITE_FIREBASE_PROJECT_ID', 'VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_APP_ID'];
  for (const key of mandatory) {
    const value = env[key]?.trim();
    if (!value || /^(replace-with-|your-)/i.test(value)) throw new Error(`Set ${key} for Firebase Hosting.`);
  }
  const api = URL.parse(env.VITE_API_URL ?? '');
  if (!api || api.protocol !== 'https:' || api.username || api.password || api.pathname !== '/' ||
      api.search || api.hash || /(?:^|\.)(?:localhost|invalid)$|^127\.|^\[::1\]$|^10\.0\.2\.2$/i.test(api.hostname)) {
    throw new Error('Set VITE_API_URL to the deployed HTTPS API origin for Firebase Hosting.');
  }
}
