import { defineConfig } from 'vite';
export default defineConfig({ ssr: { noExternal: ['@nsmc/shared'] } });
