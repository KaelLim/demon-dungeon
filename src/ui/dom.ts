// 建立 DOM 的小工具。文字一律走 textContent，不使用 innerHTML。

export type Child = Node | string | null;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, className = '', ...children: readonly Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== '') node.className = className;
  for (const c of children) if (c !== null) node.append(c);
  return node;
}

export function button(label: Child, onClick: () => void, className = 'btn', ...rest: readonly Child[]): HTMLButtonElement {
  const b = el('button', className, label, ...rest);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

export function icon(url: string, className = 'icon'): HTMLImageElement {
  const img = el('img', className);
  img.src = url;
  img.alt = '';
  img.draggable = false;
  return img;
}

/** 只在內容改變時才寫入 DOM，供每幀更新使用。 */
export class TextCell {
  private last = '';
  private readonly node: HTMLElement;

  constructor(node: HTMLElement) {
    this.node = node;
  }

  set(text: string): void {
    if (text === this.last) return;
    this.last = text;
    this.node.textContent = text;
  }
}

/** 以 transform 縮放的進度條。 */
export class Bar {
  private last = -1;
  private readonly fill: HTMLElement;

  constructor(fill: HTMLElement) {
    this.fill = fill;
  }

  set(ratio: number): void {
    const r = Math.round(Math.min(1, Math.max(0, ratio)) * 1000) / 1000;
    if (r === this.last) return;
    this.last = r;
    this.fill.style.transform = `scaleX(${r})`;
  }
}
