import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';

function rootGlbPlugin(): Plugin {
  const rootDir = import.meta.dirname;
  return {
    name: 'root-glb-resolver',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const cleanUrl = decodeURIComponent((req.url || '').split('?')[0]);
        if (!cleanUrl.toLowerCase().endsWith('.glb') && !cleanUrl.toLowerCase().endsWith('.gltf')) {
          return next();
        }
        const fileName = path.basename(cleanUrl);
        const rootFilePath = path.join(rootDir, fileName);
        if (fs.existsSync(rootFilePath) && fs.statSync(rootFilePath).isFile()) {
          const stat = fs.statSync(rootFilePath);
          const etag = `W/"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
          res.setHeader('Content-Type', fileName.endsWith('.gltf') ? 'model/gltf+json' : 'model/gltf-binary');
          res.setHeader('ETag', etag);
          res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
          if (req.headers['if-none-match'] === etag) {
            res.statusCode = 304;
            res.end();
            return;
          }
          res.setHeader('Content-Length', String(stat.size));
          fs.createReadStream(rootFilePath).pipe(res);
          return;
        }
        next();
      });
    },
    writeBundle(options) {
      const outDir = options.dir ? path.resolve(rootDir, options.dir) : path.resolve(rootDir, 'dist');
      const modelsOutDir = path.join(outDir, 'models');
      fs.mkdirSync(modelsOutDir, { recursive: true });
      for (const entry of fs.readdirSync(rootDir)) {
        if (entry.toLowerCase().endsWith('.glb') || entry.toLowerCase().endsWith('.gltf')) {
          const src = path.join(rootDir, entry);
          if (fs.statSync(src).isFile()) {
            fs.copyFileSync(src, path.join(outDir, entry));
            fs.copyFileSync(src, path.join(modelsOutDir, entry));
          }
        }
      }
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), rootGlbPlugin()],
  assetsInclude: ['**/*.glb', '**/*.gltf'],
  build: {
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) {
            return 'three-vendor';
          }
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    hmr: false
  }
});
