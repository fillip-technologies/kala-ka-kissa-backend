import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { APP_CONFIG, apiPaths } from './shared/apiEndpoints.js';
export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  const configured = new URL(APP_CONFIG.backendOrigin);
  if (env.PORT) configured.port = env.PORT;
  const target = env.API_PROXY_TARGET || configured.origin;
  return { base: '/admin/', plugins: [react()],
    server: { host:'localhost', port:Number(new URL(APP_CONFIG.adminOrigin).port || 5174), strictPort:true,
      proxy: { [apiPaths.public]:target, '/uploads':target, '/admin-assets':target, '/vendor':target } },
    build: { outDir:'dist' },
  };
});
