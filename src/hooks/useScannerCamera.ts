import { useCallback, useEffect, useRef, useState } from "react";
import { advanceStability, emptyStability } from "@/lib/card-scanner";
import { cropScannerAreas, type ScannerAreas } from "@/lib/scanner-ocr";

export function useScannerCamera(onCapture: (image: string, areas: ScannerAreas) => void, busy: boolean) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const callback = useRef(onCapture); callback.current = onCapture;
  const busyRef = useRef(busy); busyRef.current = busy;
  const state = useRef(emptyStability());
  const [active, setActive] = useState(false);
  const [auto, setAuto] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("Posicione uma carta na área marcada.");
  const [geometry, setGeometry] = useState({ aspect: 16/9, width: 34.2, height: 85 });
  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null;
    setActive(false); state.current = emptyStability();
  }, []);
  const start = async (deviceId?: string) => {
    setError(""); stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) { stop(); return; }
      video.srcObject = stream;
      await video.play();
      const h = Math.min(video.videoHeight * .85, video.videoWidth * .9 / (63/88));
      setGeometry({ aspect: video.videoWidth/video.videoHeight, width: h*(63/88)/video.videoWidth*100, height:h/video.videoHeight*100 });
      setActive(true); video.focus();
    } catch { stop(); setError("Não foi possível abrir a câmera. Permita o acesso no navegador ou envie uma foto."); }
  };
  const capture = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || busyRef.current || !streamRef.current) return;
    // The guide and crop have Pokémon card proportions in landscape and portrait.
    const h = Math.min(video.videoHeight * .85, video.videoWidth * .9 / (63/88)), w = h * (63/88);
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1100 / Math.max(w, h));
    canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
    canvas.getContext("2d")?.drawImage(video, (video.videoWidth - w) / 2, (video.videoHeight - h) / 2, w, h, 0, 0, canvas.width, canvas.height);
    state.current = { ...state.current, captured: state.current.previous };
    setStatus("Carta capturada. Troque a carta antes da próxima leitura.");
    try {
      const audio = new AudioContext(), oscillator = audio.createOscillator(), gain = audio.createGain();
      oscillator.frequency.value = 880; gain.gain.value = .06; oscillator.connect(gain); gain.connect(audio.destination);
      oscillator.start(); oscillator.stop(audio.currentTime + .09); oscillator.onended = () => { void audio.close(); };
    } catch { /* Sound permission is optional. */ }
    // Full-resolution corners for the local number reading, taken from the same stable frame.
    callback.current(canvas.toDataURL("image/jpeg", .85), cropScannerAreas(video, (video.videoWidth - w) / 2, (video.videoHeight - h) / 2, w, h));
  }, []);
  useEffect(() => {
    if (!active || !auto) return;
    state.current = emptyStability();
    const canvas = document.createElement("canvas"); canvas.width = 32; canvas.height = 44;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video?.videoWidth || !ctx || busyRef.current || document.hidden) return;
      const h = Math.min(video.videoHeight * .85, video.videoWidth * .9 / (63/88)), w = h * (63/88);
      ctx.drawImage(video, (video.videoWidth-w)/2, (video.videoHeight-h)/2, w, h, 0, 0, 32, 44);
      const pixels = ctx.getImageData(0,0,32,44).data, frame: number[] = [];
      for (let i=0;i<pixels.length;i+=4) frame.push(((pixels[i] ?? 0)+(pixels[i+1] ?? 0)+(pixels[i+2] ?? 0))/3);
      const next = advanceStability(state.current, frame, performance.now()); state.current = next.state;
      if (next.capture) capture();
      else setStatus(next.state.captured ? "Aguardando a troca da carta." : "Procurando carta parada na área marcada…");
    }, 100);
    return () => window.clearInterval(timer);
  }, [active, auto, capture]);
  useEffect(() => () => { streamRef.current?.getTracks().forEach((t) => t.stop()); }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const target = e.target;
      if (e.code !== "Space" || e.repeat || !active || busyRef.current || document.querySelector('[role="dialog"]')) return;
      // The latest quantity is focused automatically; a USB pedal must still work there.
      if (target instanceof HTMLElement && (target.closest("input:not([type=number]),textarea,select,button") || target.isContentEditable)) return;
      e.preventDefault(); capture();
    };
    window.addEventListener("keydown",key); return () => window.removeEventListener("keydown",key);
  }, [active,capture]);
  return { videoRef, active, auto, setAuto, error, status, start, stop, capture, geometry };
}
