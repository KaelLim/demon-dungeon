// 型別化事件匯流排。
// 訂閱／取消時整份複製清單，emit 時不配置記憶體，且派送途中增減訂閱是安全的。

export type EventHandler<P> = (payload: P) => void;
export type Unsubscribe = () => void;

interface Listener {
  readonly fn: EventHandler<never>;
  active: boolean;
}

/** Events 是「事件名稱 → 酬載型別」的對照，例如 { hit: HitEvent; kill: KillEvent }。 */
export class EventBus<Events extends object> {
  private readonly lists = new Map<keyof Events, readonly Listener[]>();

  /**
   * 訂閱，回傳取消函式（重複呼叫無害）。依訂閱順序呼叫。
   * 派送途中：新加入的從下一次 emit 起生效；被取消而尚未輪到的不會再被呼叫。
   */
  on<K extends keyof Events>(type: K, fn: EventHandler<Events[K]>): Unsubscribe {
    const listener: Listener = { fn, active: true };
    this.lists.set(type, [...(this.lists.get(type) ?? []), listener]);
    return () => {
      if (!listener.active) return;
      listener.active = false;
      const rest = (this.lists.get(type) ?? []).filter((l) => l !== listener);
      if (rest.length > 0) this.lists.set(type, rest);
      else this.lists.delete(type);
    };
  }

  /** 只觸發一次，觸發前就先取消，因此在處理函式內再次 emit 不會重入。 */
  once<K extends keyof Events>(type: K, fn: EventHandler<Events[K]>): Unsubscribe {
    const off = this.on(type, (payload) => {
      off();
      fn(payload);
    });
    return off;
  }

  /** 同步派送。酬載可能被發送端重複使用，處理函式不可保留其參考。 */
  emit<K extends keyof Events>(type: K, payload: Events[K]): void {
    const list = this.lists.get(type);
    if (list === undefined) return;
    for (let i = 0; i < list.length; i++) {
      const listener = list[i]!;
      if (listener.active) (listener.fn as EventHandler<Events[K]>)(payload);
    }
  }

  listenerCount(type: keyof Events): number {
    return this.lists.get(type)?.length ?? 0;
  }

  /** 取消全部訂閱，派送途中呼叫也會立即生效。 */
  clear(): void {
    for (const list of this.lists.values()) for (const l of list) l.active = false;
    this.lists.clear();
  }
}
