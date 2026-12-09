import QRCode from "react-qr-code";
import { useControllerBase } from "../api/controller-url";

export function RoomQRCode({ joinPath }: { joinPath: string }) {
  const base = useControllerBase("lan");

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
