// 鏡頭：跟隨玩家，把世界座標換算到畫面。

export class Camera {
  x = 0;
  y = 0;
  /** 每個世界單位對應的畫面像素。 */
  scale = 1;
  /** 目前可見範圍的一半（世界單位）。 */
  halfWidth = 0;
  halfHeight = 0;

  /**
   * 畫面比例與模擬設定不同時採「填滿」：寧可少看到一點，也不露出畫面外的生成點。
   * viewHalf 為模擬設定的畫面大小。
   */
  resize(screenWidth: number, screenHeight: number, viewHalfWidth: number, viewHalfHeight: number): void {
    this.scale = Math.max(screenWidth / (viewHalfWidth * 2), screenHeight / (viewHalfHeight * 2)) || 1;
    this.halfWidth = screenWidth / 2 / this.scale;
    this.halfHeight = screenHeight / 2 / this.scale;
  }

  /** 半徑 r 的物件是否可能出現在畫面上。 */
  sees(x: number, y: number, r: number): boolean {
    return Math.abs(x - this.x) <= this.halfWidth + r && Math.abs(y - this.y) <= this.halfHeight + r;
  }
}
