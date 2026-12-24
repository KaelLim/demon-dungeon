import { defineConfig } from 'vite';

export default defineConfig({
  // 相對路徑：之後用 Electron 以 file:// 載入時不必改設定
  base: './',
  build: { target: 'es2023' },
});
