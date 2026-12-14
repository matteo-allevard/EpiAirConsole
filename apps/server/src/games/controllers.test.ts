import { describe, expect, it } from "vitest";
import type { ControllerLayout } from "@byoc/protocol";
import { ControllerStore } from "./controllers";

const fire: ControllerLayout = {
  id: "fire",
  components: [{ type: "button", id: "fire", label: "Fire" }],
};
const wait: ControllerLayout = {
  id: "wait",
  components: [{ type: "label", id: "wait", text: "Wait" }],
};

describe("ControllerStore", () => {
  it("keeps the last layout of each player, per room", () => {
    const store = new ControllerStore();
    store.set("ABCD", ["p1", "p2"], fire);
    store.set("ABCD", ["p2"], wait);
    store.set("WXYZ", ["p1"], wait);
    expect(store.get("ABCD", "p1")).toBe(fire);
    expect(store.get("ABCD", "p2")).toBe(wait);
    expect(store.get("WXYZ", "p1")).toBe(wait);
    expect(store.get("ABCD", "p3")).toBeUndefined();
    expect(store.get("QQQQ", "p1")).toBeUndefined();
  });

  it("forgets a player who leaves", () => {
    const store = new ControllerStore();
    store.set("ABCD", ["p1", "p2"], fire);
    store.remove("ABCD", "p1");
    store.remove("ABCD", "p9");
    store.remove("QQQQ", "p1");
    expect(store.get("ABCD", "p1")).toBeUndefined();
    expect(store.get("ABCD", "p2")).toBe(fire);
    store.remove("ABCD", "p2");
    expect(store.clear("ABCD")).toEqual([]);
  });

  it("forgets a whole room and says who had a layout", () => {
    const store = new ControllerStore();
    store.set("ABCD", ["p1", "p2"], fire);
    expect(store.clear("ABCD")).toEqual(["p1", "p2"]);
    expect(store.get("ABCD", "p1")).toBeUndefined();
  });
});
