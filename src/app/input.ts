// 輸入：鍵盤（WASD／方向鍵）與 Gamepad API。移動用輪詢，選單動作用事件佇列。

import type { Direction } from '../ui';

/** 選單動作；pause 為 Esc、P 或手把 Start，digit 為數字鍵 1～9。 */
export type Action =
  | { readonly type: 'move'; readonly direction: Direction }
  | { readonly type: 'confirm' | 'back' | 'pause' | 'togglePanel' | 'toggleHitboxes' }
  | { readonly type: 'digit'; readonly index: number };

// 用 code 而不是 key：與鍵盤配置及中文輸入法無關
const KEY_DIRECTIONS: Readonly<Record<string, Direction>> = {
  KeyW: 'up', KeyA: 'left', KeyS: 'down', KeyD: 'right',
  ArrowUp: 'up', ArrowLeft: 'left', ArrowDown: 'down', ArrowRight: 'right',
};
const KEY_ACTIONS: Readonly<Record<string, Action>> = {
  Escape: { type: 'pause' },
  KeyP: { type: 'pause' },
  F1: { type: 'togglePanel' },
  Backquote: { type: 'togglePanel' },
  F2: { type: 'toggleHitboxes' },
};

/** 按住時會讓按鈕原生行為連續觸發的按鍵。 */
const CONFIRM_KEYS: ReadonlySet<string> = new Set(['Enter', 'NumpadEnter']);
/** 不接受文字的 input 類型；焦點留在上面時仍可操作遊戲。 */
const NON_TEXT_INPUTS: ReadonlySet<string> = new Set(['checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'color', 'file']);

const DEAD_ZONE = 0.2;
/** 搖桿超過此值才視為選單方向。 */
const STICK_PRESS = 0.6;
// 標準手把配置（W3C Gamepad 的 standard mapping）
const PAD_A = 0;
const PAD_B = 1;
const PAD_START = 9;
const PAD_DIRECTIONS: readonly (readonly [number, Direction])[] = [[12, 'up'], [13, 'down'], [14, 'left'], [15, 'right']];

/** 圓形死區，並把死區外重新映射到 0～1，避免剛推動就跳到 20% 速度。 */
export function applyDeadZone(x: number, y: number): { x: number; y: number } {
  const length = Math.hypot(x, y);
  if (length < DEAD_ZONE) return { x: 0, y: 0 };
  const k = Math.min(1, (length - DEAD_ZONE) / (1 - DEAD_ZONE)) / length;
  return { x: x * k, y: y * k };
}

type PadLike = Pick<Gamepad, 'axes'> & { readonly buttons: readonly { readonly pressed: boolean }[] };

export class Input {
  moveX = 0;
  moveY = 0;
  private readonly held = new Set<string>();
  private readonly onAction: (action: Action) => void;
  private readonly padPressed = new Set<string>();

  constructor(onAction: (action: Action) => void) {
    this.onAction = onAction;
  }

  attach(target: Window): void {
    target.addEventListener('keydown', (e) => {
      if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (this.keyDown(e.code, e.repeat)) e.preventDefault();
    });
    target.addEventListener('keyup', (e) => this.keyUp(e.code));
    // 失焦時收不到 keyup，不清掉會一直往同方向走
    target.addEventListener('blur', () => this.held.clear());
  }

  /** 回傳是否已處理。Enter 與空白鍵交給按鈕原生的行為，但擋下按住 Enter 的重複觸發，否則會連選好幾次升級。 */
  keyDown(code: string, repeat = false): boolean {
    const direction = KEY_DIRECTIONS[code];
    if (direction !== undefined) {
      this.held.add(code);
      if (!repeat) this.onAction({ type: 'move', direction });
      return true;
    }
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(code);
    if (digit !== null) {
      if (!repeat) this.onAction({ type: 'digit', index: Number(digit[1]) - 1 });
      return true;
    }
    if (repeat && CONFIRM_KEYS.has(code)) return true;
    const action = KEY_ACTIONS[code];
    if (action === undefined) return false;
    if (!repeat) this.onAction(action);
    return true;
  }

  keyUp(code: string): void {
    this.held.delete(code);
  }

  /** 每幀呼叫一次，更新 moveX、moveY 並送出手把動作。 */
  poll(pads: readonly (PadLike | null)[]): void {
    let x = 0;
    let y = 0;
    for (const code of this.held) {
      const d = KEY_DIRECTIONS[code];
      if (d === 'left') x = x === 1 ? 0 : -1;
      else if (d === 'right') x = x === -1 ? 0 : 1;
      else if (d === 'up') y = y === 1 ? 0 : -1;
      else if (d === 'down') y = y === -1 ? 0 : 1;
    }
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (pad === null || pad === undefined) continue;
      const stick = applyDeadZone(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
      let px = stick.x;
      let py = stick.y;
      const down = (b: number): boolean => pad.buttons[b]?.pressed ?? false;
      for (const [b, direction] of PAD_DIRECTIONS) {
        const pressed = down(b);
        if (pressed && direction === 'left') px = -1;
        if (pressed && direction === 'right') px = 1;
        if (pressed && direction === 'up') py = -1;
        if (pressed && direction === 'down') py = 1;
        const tilt = { up: -stick.y, down: stick.y, left: -stick.x, right: stick.x }[direction];
        this.edge(`${i}:${direction}`, pressed || tilt > STICK_PRESS, { type: 'move', direction });
      }
      this.edge(`${i}:a`, down(PAD_A), { type: 'confirm' });
      this.edge(`${i}:b`, down(PAD_B), { type: 'back' });
      this.edge(`${i}:start`, down(PAD_START), { type: 'pause' });
      if (px !== 0 || py !== 0) {
        x = px;
        y = py;
      }
    }
    this.moveX = x;
    this.moveY = y;
  }

  /** 只在剛按下的那一幀送出。 */
  private edge(key: string, pressed: boolean, action: Action): void {
    if (!pressed) this.padPressed.delete(key);
    else if (!this.padPressed.has(key)) {
      this.padPressed.add(key);
      this.onAction(action);
    }
  }
}

/** 是否正在可編輯的文字欄位中輸入。勾選框、下拉選單與唯讀的監看欄位不算。 */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const field = target.closest<HTMLInputElement | HTMLTextAreaElement>('input, textarea');
  return field !== null && !field.readOnly && !NON_TEXT_INPUTS.has(field.type);
}
