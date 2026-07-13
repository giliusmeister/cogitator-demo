import type { SlotId } from "./slotModel";

export interface SlotClassification {
  primarySlot: SlotId;
  secondarySlots: SlotId[];
  confidence: number;
}

function looksLikeBodyReaction(text: string): boolean {
  const lower = text.toLowerCase();
  return [
    "сердц", "давлен", "дрож", "напряж", "ком в горле", "сдав",
    "тошнот", "поте", "жар", "холод", "дыш", "дыхани", "груд",
    "голов", "в теле", "в груди",
    "heart", "pulse", "pressure", "shak", "tense", "nause",
    "sweat", "breath", "chest", "body felt",
  ].some((marker) => lower.includes(marker));
}

function looksLikeBehavior(text: string): boolean {
  const lower = text.toLowerCase();
  return [
    "я сделал", "я попыт", "я старал", "я отвлёк", "я отвлек",
    "я переключ", "я ушёл", "я ушел", "я избег", "я сказал",
    "я промолч", "я замолчал", "я замолчала",
    "i tried", "i did", "i avoided", "i left", "i distracted",
    "i switched", "i said", "i kept silent", "i went quiet",
  ].some((marker) => lower.includes(marker));
}

function looksLikeConsequence(text: string): boolean {
  const lower = text.toLowerCase();
  return [
    "стало", "уменьш", "усилил", "прошло", "успоко", "привело",
    "в итоге", "потом", "позже", "теперь", "осталось",
    "помогает", "вернулось", "вернулась",
    "result", "after that", "later", "afterwards", "calmed",
    "reduced", "led to", "since then", "helped",
  ].some((marker) => lower.includes(marker));
}

function looksLikeEmotion(text: string): boolean {
  const lower = text.toLowerCase();
  return [
    "тревог", "страх", "стыд", "вин", "злост", "груст", "печал",
    "раздраж", "беспомощн", "напряж", "обид", "досад", "жалост",
    "anxiety", "fear", "shame", "guilt", "anger", "sad",
    "helpless", "tension", "resent", "frustrat", "disappoint",
  ].some((marker) => lower.includes(marker));
}

function looksLikeThought(text: string): boolean {
  const lower = text.toLowerCase();
  return [
    "что ", "если ", "я не ", "мне не ", "меня не ",
    "не справ", "не успева", "не умею", "не получится",
    "должен", "должна", "должно", "надо", "обязан", "нельзя",
    "это значит", "со мной", "я опять",
    "i can't", "i am not", "i'm not", "i won't",
    "not coping", "it means", "should", "must",
  ].some((marker) => lower.includes(marker));
}

function looksLikeSituation(text: string): boolean {
  const lower = text.toLowerCase();
  return [
    "произошло", "случилось", "вчера", "сегодня", "на работе",
    "дома", "в школе", "на встрече", "в чате", "по телефону",
    "он написал", "она сказала", "начальник", "коллега",
    "happened", "yesterday", "today", "at work", "at home",
    "in class", "meeting", "message", "told me", "said",
  ].some((marker) => lower.includes(marker));
}

export function classifyMessage(text: string): SlotClassification {
  const body = looksLikeBodyReaction(text);
  const behavior = looksLikeBehavior(text);
  const consequence = looksLikeConsequence(text);
  const emotion = looksLikeEmotion(text);
  const thought = looksLikeThought(text);
  const situation = looksLikeSituation(text);

  const detected: SlotId[] = [];

  if (emotion) detected.push("emotion");
  if (thought) detected.push("thought");
  if (body) detected.push("body");
  if (behavior) detected.push("behavior");
  if (consequence) detected.push("consequences");
  if (situation) detected.push("situation");

  if (detected.length === 0) {
    return { primarySlot: "situation", secondarySlots: [], confidence: 0.2 };
  }

  const primarySlot = detected[0];
  const secondarySlots = detected.slice(1);

  return {
    primarySlot,
    secondarySlots,
    confidence: detected.length === 1 ? 0.8 : 0.6,
  };
}

export function classifyForStage(
  text: string,
  currentStage: string,
): SlotClassification {
  const generic = classifyMessage(text);

  if (generic.confidence >= 0.6) {
    return generic;
  }

  const stageToSlot: Record<string, SlotId> = {
    CBT_SITUATION: "situation",
    CBT_THOUGHT: "thought",
    CBT_EMOTION: "emotion",
    CBT_BODY: "body",
    CBT_BEHAVIOR: "behavior",
    CBT_CONSEQUENCES: "consequences",
  };

  const fallbackSlot = stageToSlot[currentStage] ?? "situation";
  return {
    primarySlot: fallbackSlot,
    secondarySlots: [],
    confidence: 0.3,
  };
}
