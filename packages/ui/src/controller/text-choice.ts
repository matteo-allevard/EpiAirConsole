/**
 * What a text field sends for what the player typed: the text without the spaces around it,
 * or `null` when there is nothing to send (empty, only spaces, or too long).
 */
export function textToSend(draft: string, maxLength: number): string | null {
  const text = draft.trim();
  return text === "" || text.length > maxLength ? null : text;
}

/** "12 characters left", shown under the field and read with it by screen readers. */
export function charactersLeft(length: number, maxLength: number): string {
  const left = Math.max(0, maxLength - length);
  return `${left} character${left === 1 ? "" : "s"} left`;
}

/**
 * The answer a choice shows as picked. A pick only holds for the options it was made on: when
 * the game changes the options, nothing is picked any more.
 */
export function pickedIndex(
  pick: { options: readonly string[]; index: number } | null,
  options: readonly string[]
): number | null {
  if (!pick || pick.options.length !== options.length) return null;
  return pick.options.every((option, i) => option === options[i]) ? pick.index : null;
}
