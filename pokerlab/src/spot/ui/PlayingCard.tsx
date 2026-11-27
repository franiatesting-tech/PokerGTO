import React from "react";
import { cardLabel, isCard, SUIT_SYMBOL } from "../cards.ts";

/** Carta accesible: el lector de pantalla oye «Rey de picas»; cuatro colores por CSS. */
export function PlayingCard({
  card,
  size = "md",
  hidden = false,
  label,
}: {
  card?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
  hidden?: boolean;
  label?: string;
}) {
  if (hidden || !card || !isCard(card))
    return (
      <span
        className={`pl-card pl-card-${size} ${hidden ? "is-back" : "is-unknown"}`}
        role="img"
        aria-label={label || (hidden ? "Carta oculta" : "Carta desconocida")}
      >
        {hidden ? "" : "?"}
      </span>
    );
  return (
    <span
      className={`pl-card pl-card-${size} suit-${card[1]}`}
      role="img"
      aria-label={label || cardLabel(card)}
    >
      <b aria-hidden="true">{card[0] === "T" ? "10" : card[0]}</b>
      <i aria-hidden="true">{SUIT_SYMBOL[card[1]]}</i>
    </span>
  );
}

export function CardRow({
  cards,
  size = "md",
  slots = 0,
  label,
}: {
  cards: string[];
  size?: "xs" | "sm" | "md" | "lg";
  slots?: number;
  label?: string;
}) {
  const empty = Math.max(0, slots - cards.length);
  return (
    <span className="pl-card-row" role="group" aria-label={label}>
      {cards.map((c) => (
        <PlayingCard key={c} card={c} size={size} />
      ))}
      {Array.from({ length: empty }, (_, k) => (
        <span key={"e" + k} className={`pl-card pl-card-${size} is-slot`} aria-hidden="true" />
      ))}
    </span>
  );
}
