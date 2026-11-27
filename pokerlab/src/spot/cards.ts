// Utilidades de cartas compartidas por el modelo de spot, la UI y las pruebas.
// Sin dependencias del DOM: se ejecutan también en Node (`node --test`).
export const RANKS = "AKQJT98765432";
export const SUITS = "shdc";
export const SUIT_NAME: Record<string, string> = {
  s: "picas",
  h: "corazones",
  d: "diamantes",
  c: "tréboles",
};
export const SUIT_SYMBOL: Record<string, string> = {
  s: "♠",
  h: "♥",
  d: "♦",
  c: "♣",
};
export const RANK_NAME: Record<string, string> = {
  A: "As",
  K: "Rey",
  Q: "Reina",
  J: "Jota",
  T: "Diez",
  "9": "Nueve",
  "8": "Ocho",
  "7": "Siete",
  "6": "Seis",
  "5": "Cinco",
  "4": "Cuatro",
  "3": "Tres",
  "2": "Dos",
};
export const CARD_RE = /^[2-9TJQKA][cdhs]$/;
export const isCard = (c: unknown): c is string =>
  typeof c === "string" && CARD_RE.test(c);
export const cardLabel = (c: string) =>
  isCard(c) ? `${RANK_NAME[c[0]]} de ${SUIT_NAME[c[1]]}` : "Carta desconocida";
export const rankValue = (r: string) => 14 - RANKS.indexOf(r); // A=14 … 2=2
export function parseCards(text: string | string[]): string[] {
  const list = Array.isArray(text)
    ? text
    : String(text || "")
        .trim()
        .split(/[\s,]+/)
        .filter(Boolean);
  return list.map((c) => c[0].toUpperCase() + c.slice(1).toLowerCase());
}
/** Clase canónica de 169: AKs, AKo, QQ. */
export function handClassOf(cards: string[]): string {
  let [a, b] = cards;
  if (rankValue(a[0]) < rankValue(b[0])) [a, b] = [b, a];
  return a[0] + b[0] + (a[0] === b[0] ? "" : a[1] === b[1] ? "s" : "o");
}
/** Todos los combos concretos de una clase, excluyendo cartas muertas. */
export function combosOfClass(cls: string, dead: string[] = []): string[][] {
  const r1 = cls[0],
    r2 = cls[1],
    kind = cls.length === 2 ? "pair" : cls[2] === "s" ? "suited" : "offsuit";
  const out: string[][] = [];
  for (const s1 of SUITS)
    for (const s2 of SUITS) {
      const a = r1 + s1,
        b = r2 + s2;
      if (kind === "pair" && SUITS.indexOf(s2) <= SUITS.indexOf(s1)) continue;
      if (kind === "suited" && s1 !== s2) continue;
      if (kind === "offsuit" && s1 === s2) continue;
      if (dead.includes(a) || dead.includes(b)) continue;
      out.push([a, b]);
    }
  return out;
}
export const classComboCount = (cls: string) =>
  cls.length === 2 ? 6 : cls.endsWith("s") ? 4 : 12;
export function duplicates(cards: string[]): string[] {
  const seen = new Set<string>(),
    dup = new Set<string>();
  for (const c of cards) (seen.has(c) ? dup : seen).add(c);
  return [...dup];
}
/** Identificador numérico del motor b-inary: 4·rango + palo (2c=0 … As=51). */
export function engineCardId(card: string): number {
  return (rankValue(card[0]) - 2) * 4 + "cdhs".indexOf(card[1]);
}
export function engineCardFromId(id: number): string {
  return "23456789TJQKA"[Math.floor(id / 4)] + "cdhs"[id % 4];
}
