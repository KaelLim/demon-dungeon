import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    // 有些測試會模擬十幾分鐘的遊戲時間，機器忙碌時會超過預設的 5 秒；這只用來攔截卡死，不是效能門檻
    testTimeout: 60_000,
  },
});
