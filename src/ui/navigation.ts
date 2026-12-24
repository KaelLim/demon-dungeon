// 選單導覽：鍵盤方向鍵與手把共用，以瀏覽器原生焦點表示目前選取的按鈕。

export type Direction = 'up' | 'down' | 'left' | 'right';

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** 從 from 往某方向找最合適的一個，回傳索引；該方向沒有則為 -1。偏離方向的距離加倍計算。 */
export function pickInDirection(from: Point, points: readonly Point[], direction: Direction): number {
  let best = -1;
  let bestScore = Infinity;
  points.forEach((p, i) => {
    const dx = p.x - from.x;
    const dy = p.y - from.y;
    const horizontal = direction === 'left' || direction === 'right';
    const forward = horizontal ? (direction === 'right' ? dx : -dx) : direction === 'down' ? dy : -dy;
    if (forward <= 4) return;
    const score = forward + 2 * Math.abs(horizontal ? dy : dx);
    if (score < bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
}

function buttonsIn(root: HTMLElement): HTMLButtonElement[] {
  return [...root.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
}

function center(node: HTMLElement): Point {
  const r = node.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/** 移動焦點；目前沒有焦點時選第一個。 */
export function moveFocus(root: HTMLElement, direction: Direction): void {
  const buttons = buttonsIn(root);
  const current = buttons.find((b) => b === document.activeElement);
  if (current === undefined) {
    buttons[0]?.focus();
    return;
  }
  const others = buttons.filter((b) => b !== current);
  others[pickInDirection(center(current), others.map(center), direction)]?.focus();
}

export function activateFocus(root: HTMLElement): void {
  const buttons = buttonsIn(root);
  const current = buttons.find((b) => b === document.activeElement);
  if (current !== undefined) current.click();
  else buttons[0]?.focus();
}
