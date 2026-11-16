import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { validateHostingEnv } from '../firebase-hosting-env';

export default defineConfig(({ mode }) => {
  if (mode === 'firebase') validateHostingEnv(loadEnv(mode, process.cwd()));
  return { plugins: [react(), tailwindcss()], server: { port: 5173, strictPort: true } };
});
