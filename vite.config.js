import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { port: 5199, host: '0.0.0.0', allowedHosts: ['.app.github.dev'] },
  build: {
    rollupOptions: {
      output: {
        // تقسيم الحزم: المحرر (CodeMirror) لوحده عشان صفحة حل المسألة تفتح
        // بالبيان والعدادات فورًا، والمحرر يجي بعدها ويتكاش لوحده.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/@codemirror|@uiw|\blezer\b/.test(id)) return 'editor';
          if (id.includes('react-router')) return 'router';
          if (id.includes('/react/') || id.includes('react-dom') || id.includes('/scheduler/')) return 'react';
          return 'vendor';
        },
      },
    },
  },
})
