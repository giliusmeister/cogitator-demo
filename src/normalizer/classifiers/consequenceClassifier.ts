const CONSEQUENCE_MARKERS = [
  "стало", "уменьш", "усилил", "прошло", "успоко", "привело",
  "в итоге", "потом", "позже", "теперь", "осталось",
  "помогает", "вернулось", "вернулась",
  "result", "after that", "later", "afterwards", "calmed",
  "reduced", "led to", "since then", "helped",
];

export function looksLikeConsequence(text: string): boolean {
  const lower = text.toLowerCase();
  return CONSEQUENCE_MARKERS.some((marker) => lower.includes(marker));
}
