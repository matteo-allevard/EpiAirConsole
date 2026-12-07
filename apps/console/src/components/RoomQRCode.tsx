import { useEffect, useState } from "react";
import QRCode from "react-qr-code";
import { getServerInfo } from "../api/server-info";

function resolveControllerBase(info: {
  controllerUrl: string | null;
  lanIp: string | null;
  controllerPort: number;
}): string {
  if (info.controllerUrl) return info.controllerUrl;
  if (info.lanIp) return `http://${info.lanIp}:${info.controllerPort}`;
  const { protocol, hostname } = window.location;
  return `${protocol}//${hostname}:${info.controllerPort}`;
}

export function RoomQRCode({ joinPath }: { joinPath: string }) {
  const [base, setBase] = useState<string>("");

  useEffect(() => {
    const envUrl = import.meta.env.VITE_CONTROLLER_URL;
    if (envUrl && !envUrl.includes("localhost") && !envUrl.includes("127.0.0.1")) {
      setBase(envUrl);
      return;
    }

    getServerInfo()
      .then((info) => setBase(resolveControllerBase(info)))
      .catch(() => {
        setBase(envUrl ?? "http://localhost:5174");
      });
  }, []);

  if (!base) {
    return <p style={{ color: "#A89FC4" }}>Preparing QR code…</p>;
  }

  const url = `${base}${joinPath}`;

  return (
    <div style={{ textAlign: "center" }}>
      <div
        style={{
          background: "#fff",
          padding: 20,
          display: "inline-block",
          borderRadius: 20,
        }}
      >
        <QRCode value={url} size={256} fgColor="#1B1530" bgColor="#FFFFFF" level="M" />
      </div>
      <p
        style={{
          fontFamily: "monospace",
          fontSize: 14,
          marginTop: 16,
          color: "#A89FC4",
          wordBreak: "break-all",
        }}
      >
        {url}
      </p>
    </div>
  );
}
