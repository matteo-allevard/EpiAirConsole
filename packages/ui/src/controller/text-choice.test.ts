import { describe, it, expect } from "vitest";
import { charactersLeft, pickedIndex, textToSend } from "./text-choice";

describe("textToSend", () => {
  it("sends the text without the spaces around it", () => {
    expect(textToSend("  I have one!  ", 60)).toBe("I have one!");
  });

  it("sends nothing for an empty field or only spaces", () => {
    expect(textToSend("", 60)).toBeNull();
    expect(textToSend("   \n ", 60)).toBeNull();
  });

  it("sends nothing above the limit, which the server would refuse", () => {
    expect(textToSend("abcdef", 5)).toBeNull();
    expect(textToSend("abcde", 5)).toBe("abcde");
    // Spaces around the text do not count.
    expect(textToSend(" abcde ", 5)).toBe("abcde");
  });
});

describe("charactersLeft", () => {
  it("counts what is left, in singular or plural", () => {
    expect(charactersLeft(0, 60)).toBe("60 characters left");
    expect(charactersLeft(59, 60)).toBe("1 character left");
    expect(charactersLeft(60, 60)).toBe("0 characters left");
  });

  it("never goes below zero", () => {
    expect(charactersLeft(70, 60)).toBe("0 characters left");
  });
});

describe("pickedIndex", () => {
  const options = ["Alice", "Bob", "Chloé"];

  it("keeps the pick while the options stay the same", () => {
    expect(pickedIndex({ options: [...options], index: 1 }, options)).toBe(1);
  });

  it("forgets the pick when the game changes the options", () => {
    expect(pickedIndex({ options, index: 1 }, ["Alice", "Chloé", "Bob"])).toBeNull();
    expect(pickedIndex({ options, index: 1 }, ["Alice", "Bob"])).toBeNull();
  });

  it("has nothing picked at first", () => {
    expect(pickedIndex(null, options)).toBeNull();
  });
});
