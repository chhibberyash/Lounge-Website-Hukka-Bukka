import { useEffect, useRef, useState } from "react";
export default function Scanner({ found }: { found: (id: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [message, set] = useState(
    "Allow camera access and center the table QR code.",
  );
  useEffect(() => {
    let stop = false,
      stream: MediaStream | undefined,
      timer: number;
    async function start() {
      try {
        const jsQR = (await import("jsqr")).default;
        if (stop) return;
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
        });
        const v = video.current;
        if (stop || !v) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        v.srcObject = stream;
        await v.play();
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        const read = () => {
          if (stop || !v) return;
          if (v.videoWidth) {
            canvas.width = 640;
            canvas.height = (640 * v.videoHeight) / v.videoWidth;
            ctx.drawImage(v, 0, 0, 640, canvas.height);
            const code = jsQR(
              ctx.getImageData(0, 0, 640, canvas.height).data,
              640,
              canvas.height,
            );
            if (code) {
              const value = code.data.trim();
              const args = new URLSearchParams(value.split("#")[1] || "");
              const id = (args.get("id") || value).toUpperCase();

              if (/^[0-9A-F]{16}$/.test(id)) {
                found(id);
                return;
              }
              set("Invalid code. Please scan a table QR.");
            }
          }
          timer = window.setTimeout(read, 180);
        };
        read();
      } catch {
        set(
          "Camera unavailable. Use HTTPS and allow camera access, or enter your table ID below.",
        );
      }
    }
    start();
    return () => {
      stop = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [found]);
  return (
    <>
      <video className="scanner" ref={video} muted playsInline />
      <p>{message}</p>
    </>
  );
}
