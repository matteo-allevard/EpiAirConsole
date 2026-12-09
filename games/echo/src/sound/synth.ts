/**
 * WebAudio synthesizer for ECHO's sounds.
 * No asset files: every sound is generated on the fly from a spec.
 */
import type { Sound } from "../rules/types";

type SynthSpec = {
  type: OscillatorType;
  freq: number;
  freqEnd: number;
  dur: number;
  gain: number;
};

const SPECS: Record<string, SynthSpec> = {
  echo_wall: { type: "square", freq: 90, freqEnd: 60, dur: 0.1, gain: 0.8 },
  echo_objective: { type: "sine", freq: 2400, freqEnd: 2200, dur: 0.5, gain: 0.9 },
  echo_prey: { type: "triangle", freq: 750, freqEnd: 700, dur: 0.3, gain: 0.6 },
  echo_predator: { type: "sawtooth", freq: 180, freqEnd: 90, dur: 0.6, gain: 0.8 },
  ping: { type: "sine", freq: 1500, freqEnd: 1400, dur: 0.05, gain: 0.15 },
  growl: { type: "sawtooth", freq: 180, freqEnd: 120, dur: 0.4, gain: 0.5 },
  whisper: { type: "sine", freq: 500, freqEnd: 400, dur: 0.3, gain: 0.6 },
  damage: { type: "square", freq: 350, freqEnd: 150, dur: 0.25, gain: 0.7 },
  alarm: { type: "sawtooth", freq: 400, freqEnd: 200, dur: 0.2, gain: 0.6 },
};

export interface Synth {
  resume(): Promise<void>;
  isReady(): boolean;
  play(sound: Sound): void;
}

export function createSynth(): Synth {
  let ctx: AudioContext | null = null;

  function ensure(): AudioContext | null {
    if (!ctx) {
      try {
        ctx = new (
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        )();
      } catch {
        return null;
      }
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  }

  return {
    async resume() {
      const c = ensure();
      if (c) await c.resume();
    },
    isReady() {
      return !!ctx && ctx.state === "running";
    },
    play(sound) {
      const c = ensure();
      if (!c) return;
      const spec = SPECS[sound.id];
      if (!spec) return;

      setTimeout(() => {
        const now = c.currentTime;
        const clamped = Math.max(-1, Math.min(1, sound.pan));
        const punchy = Math.sign(clamped) * Math.pow(Math.abs(clamped), 0.5);

        let panner: PannerNode | StereoPannerNode;
        try {
          const p = c.createPanner();
          p.panningModel = "HRTF";
          p.positionX.value = punchy * 2;
          p.positionY.value = 0;
          p.positionZ.value = -1;
          panner = p;
        } catch {
          const sp = c.createStereoPanner();
          sp.pan.value = punchy;
          panner = sp;
        }

        const gain = c.createGain();
        gain.gain.value = Math.max(0.0001, Math.min(1, (sound.volume || 0.5) * spec.gain));

        const osc = c.createOscillator();
        osc.type = spec.type;
        const pitchMul = 1 + (sound.pitchShift ?? 0);
        osc.frequency.setValueAtTime(spec.freq * pitchMul, now);
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(20, spec.freqEnd * pitchMul),
          now + spec.dur
        );

        osc.connect(panner);
        panner.connect(gain);
        gain.connect(c.destination);
        osc.start(now);
        osc.stop(now + spec.dur);
      }, sound.delayMs ?? 0);
    },
  };
}
