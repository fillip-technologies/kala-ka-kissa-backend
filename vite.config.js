import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { APP_CONFIG, apiPaths } from './shared/apiEndpoints.js';
export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  const configured = new URL(APP_CONFIG.backendOrigin);
  if (env.PORT) configured.port = env.PORT;
  const target = env.API_PROXY_TARGET || configured.origin;
  return { base: '/admin/', plugins: [react(), {
    name: 'admin-entry-redirect',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const requestUrl = new URL(req.url, 'http://localhost');
        if (requestUrl.pathname === '/' || requestUrl.pathname === '/admin') {
          res.writeHead(302, { Location: '/admin/' + requestUrl.search });
          return res.end();
        }
        next();
      });
    },
  }],
    // The shared admin source and this entry have separate node_modules folders.
    // React and its router must resolve to one instance in both dev and production.
    resolve: { dedupe: ['react', 'react-dom', 'react-router', 'react-router-dom'] },
    optimizeDeps: { include: ['react', 'react-dom/client', 'react-router-dom'] },
    server: { host:'localhost', port:Number(new URL(APP_CONFIG.adminOrigin).port || 5174), strictPort:true,
      fs: { allow: [fileURLToPath(new URL('../', import.meta.url))] },
      proxy: { [apiPaths.public]:target, '/uploads':target, '/admin-assets':target, '/vendor':target } },
    build: { outDir:'dist' },
  };
});
