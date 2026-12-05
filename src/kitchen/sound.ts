// A short chime made in the browser. No sound files needed.
let ctx: AudioContext | null = null;

/** Must be called from a tap or click the first time, or browsers block the sound. */
export function unlockSound() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    /* sound not available */
  }
}

export function soundReady() {
  return ctx?.state === "running";
}

export function chime(kind: "order" | "request" = "order") {
  if (!ctx || ctx.state !== "running") return;
  const notes = kind === "order" ? [880, 1175] : [660, 660];
  notes.forEach((freq, i) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    const start = ctx!.currentTime + i * 0.18;
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.35, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(start);
    osc.stop(start + 0.4);
  });
}
