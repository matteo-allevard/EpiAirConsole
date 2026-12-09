import { describe, expect, it } from "vitest";
import { resolveControllerBase } from "./controller-url";

const here = { protocol: "http:", hostname: "localhost" };

describe("resolveControllerBase", () => {
  it("uses the controller URL configured on the server first", () => {
    const info = {
      controllerUrl: "https://ctrl.example",
      lanIp: "192.168.1.2",
      controllerPort: 5174,
    };
    expect(resolveControllerBase(info, "lan", here)).toBe("https://ctrl.example");
  });

  it("uses the local network address for the QR code", () => {
    const info = { controllerUrl: null, lanIp: "192.168.1.2", controllerPort: 5174 };
    expect(resolveControllerBase(info, "lan", here)).toBe("http://192.168.1.2:5174");
  });

  it("uses the console's own host for simulated controllers", () => {
    const info = { controllerUrl: null, lanIp: "192.168.1.2", controllerPort: 5174 };
    expect(resolveControllerBase(info, "local", here)).toBe("http://localhost:5174");
  });
});
