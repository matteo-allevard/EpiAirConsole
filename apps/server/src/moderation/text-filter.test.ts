import { describe, it, expect } from "vitest";
import { isBlockedNickname, maskBlockedWords } from "./text-filter";
import { BLOCKED_PREFIXES, BLOCKED_WORDS, NICKNAME_ONLY_WORDS } from "./blocked-words";

describe("maskBlockedWords", () => {
  it("hides a blocked word and keeps the rest of the text as typed", () => {
    expect(maskBlockedWords("You fucking cheater!")).toBe("You ******* cheater!");
    expect(maskBlockedWords("T'es qu'un connard, Paul")).toBe("T'es qu'un *******, Paul");
  });

  it("hides every occurrence, plurals and words that start with a blocked prefix", () => {
    expect(maskBlockedWords("salope et connards")).toBe("****** et ********");
    expect(maskBlockedWords("bande d'enculés")).toBe("bande d'*******");
    expect(maskBlockedWords("MOTHERFUCKERS")).toBe("*************");
  });

  it("sees through case, accents, repeated letters and lookalike characters", () => {
    expect(maskBlockedWords("ENCULÉ")).toBe("******");
    expect(maskBlockedWords("connnnnnard")).toBe("***********");
    expect(maskBlockedWords("c0nn4rd")).toBe("*******");
    expect(maskBlockedWords("@$$hole")).toBe("*******");
    expect(maskBlockedWords("b1tch")).toBe("*****");
  });

  it("sees through separators, invisible characters and styled letters", () => {
    expect(maskBlockedWords("f.u.c.k off")).toBe("******* off");
    expect(maskBlockedWords("p-u-t-e")).toBe("*******");
    expect(maskBlockedWords("f_d_p")).toBe("*****");
    expect(maskBlockedWords("fu\u200bck")).toBe("*****");
    expect(maskBlockedWords("ｆｕｃｋ")).toBe("****");
  });

  it("hides a blocked word glued to digits", () => {
    expect(maskBlockedWords("connard69")).toBe("*******69");
    expect(maskBlockedWords("t'es pd")).toBe("t'es **");
  });

  it("keeps emoji and other characters around a hidden word", () => {
    expect(maskBlockedWords("🍺 fuck 🍺")).toBe("🍺 **** 🍺");
    expect(maskBlockedWords("(salaud)")).toBe("(******)");
  });

  it("never makes the text longer, so maxLength still holds", () => {
    const text = "Ｆｕｃｋ ce c0nnaaard 🍺 ".repeat(5);
    expect(maskBlockedWords(text).length).toBe(text.length);
  });

  it("keeps everyday words that contain a blocked word or look like one", () => {
    const safe = [
      "I have one!",
      "Pass",
      "Scunthorpe",
      "assassin",
      "classic",
      "dispute",
      "computer",
      "députe",
      "J'ai pu te voir hier",
      "Je suis en retard",
      "Niger",
      "spice",
      "shiitake",
      "Fukushima",
      "branlant",
      "Dickens",
      "Une râpe à fromage",
      "Don't bite the cards",
      "Montenegro",
      "",
    ];
    for (const text of safe) expect(maskBlockedWords(text)).toBe(text);
  });
});

describe("isBlockedNickname", () => {
  it("refuses a blocked word anywhere in a nickname", () => {
    for (const nickname of ["Connard", "le_fdp", "xX_b1tch_Xx", "pd", "negro", "Niggy"]) {
      expect(isBlockedNickname(nickname)).toBe(true);
    }
  });

  it("refuses words glued with capitals, digits or nothing at all", () => {
    for (const nickname of [
      "GrosConnard",
      "Connard69",
      "TonPereEncule",
      "grosconnard",
      "SalePute",
    ]) {
      expect(isBlockedNickname(nickname)).toBe(true);
    }
  });

  it("refuses words that are only banned in nicknames", () => {
    expect(isBlockedNickname("bite")).toBe(true);
    expect(isBlockedNickname("GrosseBite")).toBe(true);
  });

  it("accepts ordinary nicknames, even those that contain a short blocked word", () => {
    const allowed = [
      "Clément",
      "Mattéo",
      "Sam 974",
      "Dispute",
      "Spicy",
      "Computer",
      "Montenegro",
      "Pedro",
      "Biteau",
      "McDonald",
      "Assassin",
    ];
    for (const nickname of allowed) expect(isBlockedNickname(nickname)).toBe(false);
  });

  it("gives the same answer on repeated calls", () => {
    expect(isBlockedNickname("salope")).toBe(true);
    expect(isBlockedNickname("salope")).toBe(true);
  });
});

describe("blocked word lists", () => {
  it("are written in lowercase ASCII letters, so the filter can compare them", () => {
    for (const word of [...BLOCKED_WORDS, ...BLOCKED_PREFIXES, ...NICKNAME_ONLY_WORDS]) {
      expect(/^[a-z]+$/.test(word)).toBe(true);
    }
  });

  it("each hide themselves", () => {
    for (const word of [...BLOCKED_WORDS, ...BLOCKED_PREFIXES]) {
      expect(maskBlockedWords(word)).toBe("*".repeat(word.length));
      expect(isBlockedNickname(word)).toBe(true);
    }
    for (const word of NICKNAME_ONLY_WORDS) expect(isBlockedNickname(word)).toBe(true);
  });
});
