/** 取得圖示網址。由 app 層注入，因此介面不必知道圖示來自圖集或圖檔。 */
export type IconKind = 'weapon' | 'passive' | 'character' | 'gold' | 'heal';
export type IconSource = (kind: IconKind, id: string) => string;
