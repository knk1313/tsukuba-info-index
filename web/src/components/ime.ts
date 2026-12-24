export interface KeyPress {
  key: string;
  keyCode: number;
  nativeEvent: { isComposing: boolean };
}

export function isEscape({ key, keyCode, nativeEvent }: KeyPress): boolean {
  return key === "Escape" && !nativeEvent.isComposing && keyCode !== 229;
}
