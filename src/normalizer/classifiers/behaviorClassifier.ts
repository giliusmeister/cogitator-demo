const BEHAVIOR_MARKERS = [
  "я сделал", "я попыт", "я старал", "я отвлёк", "я отвлек",
  "я переключ", "я ушёл", "я ушел", "я избег", "я сказал",
  "я промолч", "я замолчал", "я замолчала",
  "i tried", "i did", "i avoided", "i left", "i distracted",
  "i switched", "i said", "i kept silent", "i went quiet",
];

export function looksLikeBehavior(text: string): boolean {
  const lower = text.toLowerCase();
  return BEHAVIOR_MARKERS.some((marker) => lower.includes(marker));
}
