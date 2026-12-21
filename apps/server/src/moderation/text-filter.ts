import { BLOCKED_PREFIXES, BLOCKED_WORDS, NICKNAME_ONLY_WORDS } from "./blocked-words";

/** Characters that players type in place of a letter: "c0nn4rd", "@sshole", "b1tch". */
const LOOKALIKES: Readonly<Record<string, string>> = {
  a: "a4@",
  b: "b8",
  e: "e3€",
  i: "i1!|",
  l: "l1|",
  o: "o0",
  s: "s5$",
  t: "t7",
};

/**
 * At most one of these may sit between two letters: "f.u.c.k", "f-u-c-k". Spaces are not
 * included on purpose: "j'ai pu te voir" must not read as a blocked word.
 */
const SEPARATOR = "[._-]?";

/**
 * A blocked word must not touch a letter, so "assassin" and "dispute" stay intact. Digits do not
 * count: "connard69" is caught.
 */
const LETTER = "[a-z]";
/** How far a prefix match goes: to the end of the word, digits included ("fucker69"). */
const REST_OF_WORD = "[a-z0-9]*";

const escapeInClass = (chars: string) => chars.replace(/[\\\]^-]/g, "\\$&");

/** "con" → "[c]+[._-]?[o0]+[._-]?[n]+": each letter may repeat or be a lookalike. */
function lettersOf(word: string): string {
  return [...word]
    .map((letter) => `[${escapeInClass(LOOKALIKES[letter] ?? letter)}]+`)
    .join(SEPARATOR);
}

/** Whole words (with an optional final "s") and beginnings of words, apart from other letters. */
function boundedSource(words: readonly string[], prefixes: readonly string[]): string {
  return (
    `(?<!${LETTER})(?:` +
    `(?:${words.map(lettersOf).join("|")})s?(?!${LETTER})` +
    `|(?:${prefixes.map(lettersOf).join("|")})${REST_OF_WORD}` +
    ")"
  );
}

const TEXT_SOURCE = boundedSource(BLOCKED_WORDS, BLOCKED_PREFIXES);
const FIND_ALL = new RegExp(TEXT_SOURCE, "g");

/**
 * Nicknames are often glued together ("grosconnard"): the long blocked words, which are no
 * part of an ordinary word, are found anywhere in them. The short ones keep their boundaries,
 * so "Dispute" and "Spicy" stay allowed.
 */
export const MIN_LENGTH_ANYWHERE = 6;
const LONG_TERMS = [...BLOCKED_WORDS, ...BLOCKED_PREFIXES].filter(
  (term) => term.length >= MIN_LENGTH_ANYWHERE
);
const NICKNAME = new RegExp(
  `${boundedSource([...BLOCKED_WORDS, ...NICKNAME_ONLY_WORDS], BLOCKED_PREFIXES)}` +
    `|${LONG_TERMS.map(lettersOf).join("|")}`
);

interface Folded {
  /** Lowercase, without accents, invisible characters or styled letters ("ｆ" → "f"). */
  text: string;
  /** For each character of `text`, where it comes from in the original string. */
  from: number[];
  to: number[];
}

function fold(original: string): Folded {
  let text = "";
  const from: number[] = [];
  const to: number[] = [];
  let index = 0;
  for (const char of original) {
    const end = index + char.length;
    const plain = char
      .normalize("NFKD")
      .replace(/[\p{M}\p{Cf}]/gu, "")
      .toLowerCase();
    for (let unit = 0; unit < plain.length; unit++) {
      from.push(index);
      to.push(end);
    }
    text += plain;
    index = end;
  }
  return { text, from, to };
}

/**
 * True when a nickname must be refused. Stricter than the text filter: a capital letter starts
 * a new word ("GrosConnard"), long blocked words count anywhere, and a few words that are
 * ordinary in a sentence ("bite", an English verb) are refused in a nickname only.
 */
export function isBlockedNickname(nickname: string): boolean {
  const words = nickname.replace(/(\p{Ll})(?=\p{Lu})/gu, "$1 ");
  return NICKNAME.test(fold(words).text);
}

/**
 * Replaces every blocked word with as many `*` as it has visible characters, and keeps the rest
 * of the text as typed. Used on text inputs, which the game shows on the TV.
 */
export function maskBlockedWords(text: string): string {
  const folded = fold(text);
  let result = "";
  let last = 0;
  for (const match of folded.text.matchAll(FIND_ALL)) {
    // A match is never empty, so both ends exist.
    const at = match.index ?? 0;
    const start = folded.from[at]!;
    const end = folded.to[at + match[0].length - 1]!;
    result += text.slice(last, start) + text.slice(start, end).replace(/\S/gu, "*");
    last = end;
  }
  return result + text.slice(last);
}
