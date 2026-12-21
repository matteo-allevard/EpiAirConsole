// Words the server hides from nicknames and text inputs (E11-04), so that nothing offensive
// reaches the TV. See docs/technical/text-filter.md.
//
// Written in lowercase, without accents. The filter folds case, accents, repeated letters
// ("connnnard") and lookalike characters ("c0nn4rd", "@sshole") before it compares.
//
// The list targets insults, slurs and sexual terms in French and English. It leaves out mild
// swearing ("merde", "damn") and words with an everyday meaning in the other language, such as
// "retard" (French for "late"), or keeps them for nicknames only ("bite", an English verb).
// Before adding a word, add a sentence that must stay intact to text-filter.test.ts.

/**
 * Whole words, with an optional final "s": "connards" and "connard69" are hidden, "dispute" is
 * not. In nicknames, the words of 6 letters or more are also found inside other words.
 */
export const BLOCKED_WORDS = [
  // French
  "batard",
  "batarde",
  "bicot",
  "bougnoule",
  "branleur",
  "branleuse",
  "conasse",
  "connard",
  "connarde",
  "connasse",
  "enfoire",
  "enfoiree",
  "fdp",
  "gouine",
  "grognasse",
  "negre",
  "negresse",
  "negro",
  "ntm",
  "pd",
  "pede",
  "petasse",
  "pouffiasse",
  "poufiasse",
  "pute",
  "salaud",
  "salopard",
  "salope",
  "tarlouze",
  "trouduc",
  "youpin",
  // English
  "arsehole",
  "asshole",
  "bastard",
  "cocksucker",
  "dickhead",
  "faggot",
  "fuk",
  "kike",
  "nigger",
  "retarded",
  "spic",
  "tranny",
  "twat",
  "wanker",
  "wetback",
] as const;

/** Beginnings of words: every word that starts with one is hidden ("enculés", "fucking"). */
export const BLOCKED_PREFIXES = [
  // French
  "encul",
  "niqu",
  "neg",
  // English
  "bitch",
  "cunt",
  "fck",
  "fuck",
  "motherfuck",
  "nigg",
  "slut",
  "whore",
] as const;

/** Ordinary in a sentence, so never hidden in a text, but refused in a nickname. */
export const NICKNAME_ONLY_WORDS = ["bite"] as const;
