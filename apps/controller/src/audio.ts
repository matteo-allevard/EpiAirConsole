import type { SoundSpec } from "@byoc/protocol";

export interface AudioController {
  playSound(spec: SoundSpec): void;
  startQte(): void;
  updateQte(hotness: number): void;
  stopQte(): void;
  vibrate(pattern: number[]): void;
}

export function createControllerAudio(): AudioController {
  let ctx: AudioContext | null = null;
  let qteOsc1: OscillatorNode | null = null;
  let qteOsc2: OscillatorNode | null = null;
  let qteGain: GainNode | null = null;

  function ensure(): AudioContext | null {
    if (!ctx) {
      try {
        ctx = new AudioContext();
      } catch {
        return null;
      }
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  }

  return {
    playSound(spec) {
      const c = ensure();
      if (!c) return;
      const delay = spec.delayMs ?? 0;

      setTimeout(() => {
        const now = c.currentTime;
        const panner = c.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, spec.pan ?? 0));

        const gain = c.createGain();
        gain.gain.value = Math.max(0.0001, Math.min(1, spec.volume ?? 0.5));

        const pitchMul = 1 + (spec.pitchShift ?? 0);
        const dur = spec.durationMs / 1000;

        const osc = c.createOscillator();
        osc.type = spec.waveform;
        osc.frequency.setValueAtTime(spec.frequency * pitchMul, now);
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(20, spec.frequencyEnd * pitchMul),
          now + dur
        );
        osc.connect(panner);
        panner.connect(gain);
        gain.connect(c.destination);
        osc.start(now);
        osc.stop(now + dur);

        if (spec.harmonic) {
          const h = c.createOscillator();
          h.type = "sine";
          h.frequency.setValueAtTime(spec.frequency * spec.harmonic * pitchMul, now);
          h.frequency.exponentialRampToValueAtTime(
            Math.max(20, spec.frequencyEnd * spec.harmonic * pitchMul),
            now + dur
          );
          const hg = c.createGain();
          hg.gain.value = 0.5;
          h.connect(hg);
          hg.connect(gain);
          h.start(now);
          h.stop(now + dur);
        }
      }, delay);
    },

    startQte() {
      if (qteOsc1) return;
      const c = ensure();
      if (!c) return;
      qteOsc1 = c.createOscillator();
      qteOsc1.type = "sine";
      qteOsc1.frequency.value = 330;
      qteOsc2 = c.createOscillator();
      qteOsc2.type = "sine";
      qteOsc2.frequency.value = 330;
      qteGain = c.createGain();
      qteGain.gain.value = 0.05;
      qteOsc1.connect(qteGain);
      qteOsc2.connect(qteGain);
      qteGain.connect(c.destination);
      qteOsc1.start();
      qteOsc2.start();
    },

    updateQte(hotness) {
      if (!qteOsc2 || !qteGain || !ctx) return;
      const h = Math.max(0, Math.min(1, hotness));
      const freq = 330 * (1 + (1 - h) * 0.06);
      qteOsc2.frequency.setTargetAtTime(freq, ctx.currentTime, 0.05);
      qteGain.gain.setTargetAtTime(0.05 + 0.15 * h, ctx.currentTime, 0.05);
    },

    stopQte() {
      if (qteOsc1)
        try {
          qteOsc1.stop();
        } catch {
          /* ignored */
        }
      if (qteOsc2)
        try {
          qteOsc2.stop();
        } catch {
          /* ignored */
        }
      if (qteGain)
        try {
          qteGain.disconnect();
        } catch {
          /* ignored */
        }
      qteOsc1 = qteOsc2 = qteGain = null;
    },

    vibrate(pattern) {
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate(pattern);
      }
    },
  };
}

let shared: AudioController | null = null;

/** A single AudioContext for the whole controller page. Created on first use. */
export function getControllerAudio(): AudioController {
  if (!shared) shared = createControllerAudio();
  return shared;
}
