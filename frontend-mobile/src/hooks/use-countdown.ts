import { useEffect, useState } from "react";

export function useCountdown(targetMs: number | null): number | null {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (targetMs == null) {
      setSecondsLeft(null);
      return;
    }

    const tick = () =>
      setSecondsLeft(Math.max(0, Math.floor((targetMs - Date.now()) / 1000)));

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [targetMs]);

  return secondsLeft;
}

export function formatCountdown(totalSeconds: number) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${pad(m)}:${pad(s)}`;
}