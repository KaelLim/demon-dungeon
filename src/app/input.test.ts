import { afterEach, describe, expect, it, vi } from 'vitest';
import { Input, applyDeadZone, type Action } from './input';

function pad(axes: number[], pressed: number[] = []): { axes: number[]; buttons: { pressed: boolean }[] } {
  return { axes, buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) })) };
}

function create(): { input: Input; actions: Action[] } {
  const actions: Action[] = [];
  return { input: new Input((a) => actions.push(a)), actions };
}

describe('Input', () => {
  it('WASD 與方向鍵都能移動，相反方向抵銷', () => {
    const { input } = create();
    input.keyDown('KeyD');
    input.keyDown('ArrowUp');
    input.poll([]);
    expect([input.moveX, input.moveY]).toEqual([1, -1]);
    input.keyDown('KeyA');
    input.poll([]);
    expect(input.moveX).toBe(0);
    input.keyUp('KeyD');
    input.poll([]);
    expect(input.moveX).toBe(-1);
  });

  it('按住重複觸發時不重送選單動作', () => {
    const { input, actions } = create();
    input.keyDown('Escape');
    input.keyDown('Escape', true);
    input.keyDown('Digit2');
    expect(actions).toEqual([{ type: 'pause' }, { type: 'digit', index: 1 }]);
  });

  it('不攔截 Enter 與空白鍵', () => {
    const { input } = create();
    expect(input.keyDown('Enter')).toBe(false);
    expect(input.keyDown('Space')).toBe(false);
  });

  it('手把：搖桿類比移動，按鍵只在按下瞬間觸發', () => {
    const { input, actions } = create();
    input.poll([null, pad([0.6, 0], [0])]);
    expect(input.moveX).toBeCloseTo(0.5);
    input.poll([null, pad([0.6, 0], [0])]);
    expect(actions.filter((a) => a.type === 'confirm')).toHaveLength(1);
    input.poll([null, pad([0, 0])]);
    input.poll([null, pad([0, 0], [0])]);
    expect(actions.filter((a) => a.type === 'confirm')).toHaveLength(2);
  });

  it('死區內為 0，推到底為 1', () => {
    expect(applyDeadZone(0.1, 0.1)).toEqual({ x: 0, y: 0 });
    expect(applyDeadZone(0, -1).y).toBeCloseTo(-1);
  });
});

describe('Input 接上視窗', () => {
  class FakeElement {
    readonly type: string;
    readonly readOnly: boolean;
    constructor(type = '', readOnly = false) {
      this.type = type;
      this.readOnly = readOnly;
    }
    /** 以 type 代表標籤：select 之外都是 input 或 textarea，空字串為一般元素。 */
    closest(selector: string): FakeElement | null {
      if (this.type === '') return null;
      const tag = this.type.startsWith('select') ? 'select' : this.type === 'textarea' ? 'textarea' : 'input';
      return selector.split(',').some((s) => s.trim() === tag) ? this : null;
    }
  }

  function attach(): { actions: Action[]; input: Input; press: (target: FakeElement, code: string, repeat?: boolean) => boolean } {
    vi.stubGlobal('HTMLElement', FakeElement);
    const { input, actions } = create();
    const target = new EventTarget();
    input.attach(target as Window);
    return {
      actions, input,
      press(element, code, repeat = false) {
        const e = Object.assign(new Event('keydown', { cancelable: true }), { code, repeat });
        Object.defineProperty(e, 'target', { value: element });
        target.dispatchEvent(e);
        return e.defaultPrevented;
      },
    };
  }

  afterEach(() => vi.unstubAllGlobals());

  it.each(['checkbox', 'select-one', 'range', 'button'])('焦點在 %s 時仍可操作遊戲', (type) => {
    const { actions, input, press } = attach();
    const element = new FakeElement(type);
    press(element, 'KeyD');
    press(element, 'Escape');
    press(element, 'F2');
    input.poll([]);
    expect(input.moveX).toBe(1);
    expect(actions.map((a) => a.type)).toEqual(['move', 'pause', 'toggleHitboxes']);
  });

  it('唯讀的監看欄位不算輸入文字，可編輯的才算', () => {
    const { actions, press } = attach();
    press(new FakeElement('textarea', true), 'Escape');
    expect(actions).toHaveLength(1);
    for (const type of ['text', 'number', 'textarea']) expect(press(new FakeElement(type), 'KeyD')).toBe(false);
    expect(actions).toHaveLength(1);
  });

  it('按住 Enter 只有第一次會觸發按鈕', () => {
    const { press } = attach();
    const button = new FakeElement();
    for (const code of ['Enter', 'NumpadEnter']) {
      expect(press(button, code)).toBe(false);
      expect(press(button, code, true)).toBe(true);
    }
  });
});
