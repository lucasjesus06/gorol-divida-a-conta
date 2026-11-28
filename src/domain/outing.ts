import { DomainError } from "./domain-error";

export const outingKinds = ["event", "recurring"] as const;
export type OutingKind = (typeof outingKinds)[number];

export const outingStatuses = ["active", "closed"] as const;
export type OutingStatus = (typeof outingStatuses)[number];

export const outingRoles = ["admin", "member"] as const;
export type OutingRole = (typeof outingRoles)[number];

export const OUTING_NAME_MAX_LENGTH = 120;

export function normalizeOutingName(value: string): string {
  const name = value.trim().replace(/\s+/g, " ");
  if (name === "") {
    throw new DomainError("outing_name_required", "Dê um nome para o rolê.");
  }
  if (name.length > OUTING_NAME_MAX_LENGTH) {
    throw new DomainError(
      "outing_name_too_long",
      `O nome do rolê pode ter no máximo ${OUTING_NAME_MAX_LENGTH} caracteres.`,
    );
  }
  return name;
}

export function parseOutingKind(value: unknown): OutingKind {
  if (outingKinds.includes(value as OutingKind)) {
    return value as OutingKind;
  }
  throw new DomainError("invalid_outing_kind", "Escolha se o rolê é pontual ou recorrente.");
}

/** The emojis an outing icon can have; without one, the icon shows the first letter of the name. */
export const outingIconEmojis = ["🍺", "🎂", "🍖", "🏖️", "🍕", "⚽", "🎸", "🏠", "✈️", "🎉", "🎮", "💼"] as const;
export type OutingIconEmoji = (typeof outingIconEmojis)[number];

/** The six colors of an outing icon (tokens --outing-<color> in globals.css). */
export const outingIconColors = ["violet", "mint", "pink", "blue", "amber", "orange"] as const;
export type OutingIconColor = (typeof outingIconColors)[number];

export type OutingIcon = { emoji: OutingIconEmoji | null; color: OutingIconColor; shine: boolean };

export const DEFAULT_OUTING_ICON: OutingIcon = { emoji: null, color: "violet", shine: false };

/** The icon chosen when creating an outing; nothing chosen is the default (initial, violet, no shine). */
export function parseOutingIcon(input: { emoji?: unknown; color?: unknown; shine?: unknown }): OutingIcon {
  const emoji = input.emoji === undefined || input.emoji === null || input.emoji === "" ? null : input.emoji;
  if (emoji !== null && !outingIconEmojis.includes(emoji as OutingIconEmoji)) {
    throw new DomainError("invalid_outing_icon", "Escolha um dos ícones da lista.");
  }
  const color = input.color === undefined || input.color === "" ? DEFAULT_OUTING_ICON.color : input.color;
  if (!outingIconColors.includes(color as OutingIconColor)) {
    throw new DomainError("invalid_outing_color", "Escolha uma das cores da lista.");
  }
  return { emoji: emoji as OutingIconEmoji | null, color: color as OutingIconColor, shine: input.shine === true || input.shine === "on" || input.shine === "true" };
}
