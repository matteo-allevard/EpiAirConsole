import { describe, expect, it } from "vitest";
import { isLocalUrl, serverBaseUrl } from "./server-url";

describe("isLocalUrl", () => {
  it("recognises local addresses", () => {
    expect(isLocalUrl("http://localhost:3000")).toBe(true);
    expect(isLocalUrl("http://127.0.0.1:3000/")).toBe(true);
    expect(isLocalUrl("HTTP://LOCALHOST")).toBe(true);
  });

  it("does not take other hosts for local ones", () => {
    expect(isLocalUrl("https://byoc-server.onrender.com")).toBe(false);
    expect(isLocalUrl("http://192.168.1.42:3000")).toBe(false);
    expect(isLocalUrl("http://localhost.example.com")).toBe(false);
  });
});

describe("serverBaseUrl", () => {
  it("uses a real address as is, without trailing slash", () => {
    expect(serverBaseUrl("https://byoc-server.onrender.com/")).toBe(
      "https://byoc-server.onrender.com"
    );
  });

  it("uses the page's own origin for an empty or local address", () => {
    expect(serverBaseUrl(undefined)).toBe("");
    expect(serverBaseUrl("")).toBe("");
    expect(serverBaseUrl("http://localhost:3000")).toBe("");
  });
});
