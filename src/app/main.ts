// 進入點。網址參數：?seed=文字 固定種子、?duration=秒數、?wave=波次表 id、?debug 直接開啟除錯面板。

import { Application } from 'pixi.js';
import * as content from '../content';
import { Atlas } from '../render';
import { t } from '../strings';
import { el } from '../ui/dom';
import { App } from './app';

async function main(): Promise<void> {
  const host = document.getElementById('app');
  const ui = document.getElementById('ui');
  if (host === null || ui === null) throw new Error('找不到 #app 或 #ui 容器');

  const pixi = new Application();
  await pixi.init({
    resizeTo: window,
    background: 0x14101c,
    antialias: true,
    autoDensity: true,
    // 超過 2 倍肉眼難辨，但填充量會暴增
    resolution: Math.min(2, window.devicePixelRatio),
    preference: 'webgl',
    autoStart: false,
    sharedTicker: false,
  });
  host.append(pixi.canvas);

  const params = new URLSearchParams(location.search);
  const app = new App(pixi, await Atlas.build(Object.values(content)), content, ui, params);
  app.start();
  if (params.has('debug')) await app.togglePanel();
  // 開發時可在主控台操作；正式建置會移除
  if (import.meta.env.DEV) Object.assign(window, { app });
}

main().catch((error: unknown) => {
  console.error(error);
  document.body.append(el('div', 'fatal', t('app.webglError')));
});
