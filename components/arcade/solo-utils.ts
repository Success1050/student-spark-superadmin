/** Pure Fisher-Yates shuffle returning a new array. */
export function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Shuffles letters of a word, ensuring it never stays identical to the target when > 1 unique char. */
export function scrambleWordLetters(word: string): string[] {
  const letters = String(word || "").toUpperCase().split("");
  if (new Set(letters).size <= 1) return letters;
  for (let i = 0; i < 6; i++) {
    const shuffled = shuffleArray(letters);
    if (shuffled.join("") !== word.toUpperCase()) return shuffled;
  }
  return letters.reverse();
}

/** Shuffles steps/items for Order It, ensuring the initial sequence differs from the solved answer. */
export function shuffleOrderItems(items: readonly string[]): string[] {
  if (items.length <= 1) return [...items];
  for (let i = 0; i < 6; i++) {
    const shuffled = shuffleArray(items);
    if (JSON.stringify(shuffled) !== JSON.stringify(items)) return shuffled;
  }
  return [...items].reverse();
}

export const SPEED_MATH_TOPIC_OPTIONS = [
  { key: "ARITHMETIC", label: "Arithmetic" },
  { key: "PERCENTAGES", label: "Percentages" },
  { key: "FRACTIONS", label: "Fractions" },
  { key: "ALGEBRA", label: "Algebra" },
  { key: "POWERS_ROOTS", label: "Powers & Roots" },
  { key: "GEOMETRY", label: "Geometry" },
] as const;

export const BATTLE_EMOJIS = ["🔥", "🤯", "👏", "⚡", "😎"] as const;
export const GROUP_EMOJIS = ["🔥", "🤯", "👏", "⚡", "😎", "😂", "💪", "🎉"] as const;
