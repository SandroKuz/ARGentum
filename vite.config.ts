import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [react()],
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
      // Expose git-derived version for Sentry release tracking
      '__APP_VERSION__': JSON.stringify(process.env.npm_package_version ?? "dev"),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      proxy: {
        '/api': 'http://localhost:3000',
      },
    },
    build: {
      chunkSizeWarningLimit: 600,
      rollupOptions: {
        output: {
          manualChunks(id) {
            // Keep the WHOLE 3D cluster in one chunk. model-viewer depends on
            // @monogrid/gainmap-js which depends on three; if gainmap lands in
            // the catch-all "vendor" while three/model-viewer are in
            // "vendor-viewer", rollup emits a circular chunk and the browser
            // throws a TDZ ReferenceError ("Cannot access 'X' before
            // initialization") → blank page in prod. Grouping them avoids it.
            if (id.includes("@google/model-viewer") ||
                id.includes("@monogrid") ||
                id.includes("node_modules/three") ||
                id.includes("three-stdlib")) return "vendor-viewer";
            if (id.includes("@sentry"))                return "vendor-sentry";
            if (id.includes("react-router") || id.includes("react-dom") || id.includes("/react/")) return "vendor-react";
            if (id.includes("lucide-react"))           return "vendor-icons";
            if (id.includes("zod") || id.includes("papaparse")) return "vendor-utils";
            if (id.includes("@anthropic-ai"))          return "vendor-ai";
            if (id.includes("node_modules"))           return "vendor";
          },
        },
      },
    },
  };
});
