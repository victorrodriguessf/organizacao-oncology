// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({ plugins: [react(), tailwindcss()], server: { fs: { deny: ['**/data/**', '**/data-demo/**', '**/test-results/**', '**/credenciais.json', '**/banco.json', '**/.env*', '**/*.xlsx'] } } });
