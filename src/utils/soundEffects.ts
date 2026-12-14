import type { Activity, LessonSoundTheme, SafeActivity } from '../types';

const SFX_STORAGE_KEY = 'tmp_sfx_enabled';
const AMBIENT_STORAGE_KEY = 'tmp_ambient_enabled';

let audioCtx: AudioContext | null = null;
let sfxEnabledCache: boolean | null = null;
let ambientEnabledCache: boolean | null = null;

// Active ambient nodes
let ambientTimer: number | null = null;
let ambientMasterGain: GainNode | null = null;
let ambientNoiseSource: AudioBufferSourceNode | null = null;
let activeAmbientTheme: LessonSoundTheme | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSfxEnabled(): boolean {
  if (sfxEnabledCache !== null) return sfxEnabledCache;
  if (typeof window === 'undefined') return true;
  const raw = localStorage.getItem(SFX_STORAGE_KEY);
  sfxEnabledCache = raw === null ? true : raw === 'true';
  return sfxEnabledCache;
}

export function setSfxEnabled(enabled: boolean): void {
  sfxEnabledCache = enabled;
  if (typeof window !== 'undefined') {
    localStorage.setItem(SFX_STORAGE_KEY, String(enabled));
  }
}

export function isAmbientEnabled(): boolean {
  if (ambientEnabledCache !== null) return ambientEnabledCache;
  if (typeof window === 'undefined') return false;
  ambientEnabledCache = localStorage.getItem(AMBIENT_STORAGE_KEY) === 'true';
  return ambientEnabledCache;
}

export function setAmbientEnabled(enabled: boolean): void {
  ambientEnabledCache = enabled;
  if (typeof window !== 'undefined') {
    localStorage.setItem(AMBIENT_STORAGE_KEY, String(enabled));
  }
  if (!enabled) {
    stopThemeAmbient();
  }
}

export function resolveLessonTheme(
  activity?: Partial<Activity | SafeActivity> | null
): LessonSoundTheme {
  if (activity?.soundTheme) return activity.soundTheme;
  const haystack = `${activity?.title || ''} ${activity?.unit || ''} ${
    activity?.coverImage || ''
  }`.toLowerCase();
  if (
    haystack.includes('lighthouse') ||
    haystack.includes('lake') ||
    haystack.includes('sea') ||
    haystack.includes('ocean') ||
    haystack.includes('ประภาคาร')
  ) {
    return 'lighthouse';
  }
  if (
    haystack.includes('vault') ||
    haystack.includes('cyber') ||
    haystack.includes('code') ||
    haystack.includes('password') ||
    haystack.includes('robot')
  ) {
    return 'cyber';
  }
  if (
    haystack.includes('space') ||
    haystack.includes('adventure') ||
    haystack.includes('forest') ||
    haystack.includes('island') ||
    haystack.includes('map')
  ) {
    return 'adventure';
  }
  return 'mystery';
}

export function getThemeLabel(theme: LessonSoundTheme, th: boolean): string {
  switch (theme) {
    case 'lighthouse':
      return th ? 'ธีมประภาคาร & คลื่นทะเลสาบ' : 'Lighthouse & Lake Waves';
    case 'cyber':
      return th ? 'ธีมรหัสลับ & ตู้เซฟดิจิทัล' : 'Cipher & Digital Vault';
    case 'adventure':
      return th ? 'ธีมผจญภัย & คริสตัล' : 'Adventure & Crystal';
    case 'mystery':
    default:
      return th ? 'ธีมนักสืบ & ห้องสมุดปริศนา' : 'Mystery & Library';
  }
}

function playTone(
  ctx: AudioContext,
  freq: number,
  options: {
    endFreq?: number;
    type?: OscillatorType;
    gain?: number;
    duration?: number;
    delay?: number;
  } = {}
) {
  const {
    endFreq,
    type = 'sine',
    gain = 0.06,
    duration = 0.08,
    delay = 0,
  } = options;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + duration);
  }
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/**
 * Tactile Liquid Glass button click sound, subtly colored by the active lesson theme.
 */
export function playButtonClick(
  variant: 'default' | 'primary' | 'soft' = 'default',
  theme: LessonSoundTheme = 'mystery'
): void {
  if (!isSfxEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (variant === 'soft') {
    playTone(ctx, 640, { endFreq: 860, type: 'sine', gain: 0.035, duration: 0.05 });
    return;
  }

  switch (theme) {
    case 'lighthouse':
      // Liquid water-droplet glass tap
      playTone(ctx, variant === 'primary' ? 760 : 620, {
        endFreq: variant === 'primary' ? 1180 : 940,
        type: 'sine',
        gain: variant === 'primary' ? 0.065 : 0.045,
        duration: 0.075,
      });
      if (variant === 'primary') {
        playTone(ctx, 1240, { type: 'triangle', gain: 0.028, duration: 0.11, delay: 0.03 });
      }
      break;
    case 'cyber':
      // Crisp glass keypad blip
      playTone(ctx, variant === 'primary' ? 880 : 720, {
        endFreq: variant === 'primary' ? 1320 : 880,
        type: 'triangle',
        gain: 0.045,
        duration: 0.055,
      });
      break;
    case 'adventure':
      // Bright crystal marimba tap
      playTone(ctx, variant === 'primary' ? 660 : 540, {
        endFreq: 900,
        type: 'sine',
        gain: 0.055,
        duration: 0.07,
      });
      break;
    case 'mystery':
    default:
      // Warm tactile glass & mechanical detent click
      playTone(ctx, variant === 'primary' ? 580 : 480, {
        endFreq: variant === 'primary' ? 860 : 680,
        type: 'sine',
        gain: variant === 'primary' ? 0.06 : 0.042,
        duration: 0.06,
      });
      playTone(ctx, 1480, { type: 'sine', gain: 0.018, duration: 0.03 });
      break;
  }
}

export function playVocabTap(theme: LessonSoundTheme = 'mystery'): void {
  if (!isSfxEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (theme === 'lighthouse') {
    playTone(ctx, 680, { endFreq: 1080, type: 'sine', gain: 0.05, duration: 0.09 });
    playTone(ctx, 1080, { type: 'sine', gain: 0.03, duration: 0.14, delay: 0.045 });
  } else {
    playTone(ctx, 784, { type: 'sine', gain: 0.045, duration: 0.09 });
    playTone(ctx, 1046.5, { type: 'sine', gain: 0.035, duration: 0.12, delay: 0.04 });
  }
}

export function playHintSound(theme: LessonSoundTheme = 'mystery'): void {
  if (!isSfxEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const base = theme === 'lighthouse' ? 587.33 : theme === 'cyber' ? 659.25 : 523.25;
  playTone(ctx, base, { type: 'triangle', gain: 0.05, duration: 0.12 });
  playTone(ctx, base * 1.5, { type: 'sine', gain: 0.045, duration: 0.2, delay: 0.07 });
}

export function playSuccessSound(theme: LessonSoundTheme = 'mystery'): void {
  if (!isSfxEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (theme === 'lighthouse') {
    // Shimmering coastal bell triad (D5 - F#5 - A5 - D6)
    [587.33, 739.99, 880, 1174.66].forEach((f, idx) => {
      playTone(ctx, f, { type: 'sine', gain: 0.055, duration: 0.28, delay: idx * 0.07 });
    });
  } else if (theme === 'cyber') {
    // Digital harmonic confirm
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      playTone(ctx, f, { type: 'triangle', gain: 0.045, duration: 0.18, delay: idx * 0.055 });
    });
  } else if (theme === 'adventure') {
    // Bright uplifting chime
    [493.88, 659.25, 783.99, 987.77].forEach((f, idx) => {
      playTone(ctx, f, { type: 'sine', gain: 0.055, duration: 0.24, delay: idx * 0.06 });
    });
  } else {
    // Warm detective chime (C5 - E5 - G5 - C6)
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      playTone(ctx, f, { type: 'sine', gain: 0.055, duration: 0.24, delay: idx * 0.065 });
    });
  }
}

export function playTryAgainSound(theme: LessonSoundTheme = 'mystery'): void {
  if (!isSfxEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  // Gentle, non-punitive warm wood/glass reminder
  const f1 = theme === 'cyber' ? 370 : 330;
  playTone(ctx, f1, { endFreq: 275, type: 'sine', gain: 0.05, duration: 0.14 });
  playTone(ctx, 275, { endFreq: 245, type: 'sine', gain: 0.04, duration: 0.18, delay: 0.11 });
}

export function playMissionEnterSound(theme: LessonSoundTheme = 'mystery'): void {
  if (!isSfxEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (theme === 'lighthouse') {
    // Distant lighthouse beacon resonance + wave chime
    playTone(ctx, 196, { type: 'sine', gain: 0.045, duration: 0.55 });
    playTone(ctx, 587.33, { type: 'sine', gain: 0.04, duration: 0.35, delay: 0.12 });
    playTone(ctx, 880, { type: 'sine', gain: 0.035, duration: 0.4, delay: 0.24 });
  } else if (theme === 'cyber') {
    [440, 554.37, 659.25].forEach((f, i) =>
      playTone(ctx, f, { type: 'triangle', gain: 0.04, duration: 0.18, delay: i * 0.07 })
    );
  } else {
    // Mystery dossier / case open
    playTone(ctx, 392, { type: 'sine', gain: 0.045, duration: 0.2 });
    playTone(ctx, 493.88, { type: 'sine', gain: 0.045, duration: 0.24, delay: 0.09 });
    playTone(ctx, 587.33, { type: 'sine', gain: 0.045, duration: 0.32, delay: 0.18 });
  }
}

export function playVaultUnlockSound(theme: LessonSoundTheme = 'mystery'): void {
  if (!isSfxEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const notes =
    theme === 'lighthouse'
      ? [392, 493.88, 587.33, 739.99, 987.77]
      : [392, 523.25, 659.25, 783.99, 1046.5];
  notes.forEach((f, idx) => {
    playTone(ctx, f, {
      type: idx === notes.length - 1 ? 'triangle' : 'sine',
      gain: 0.06,
      duration: idx === notes.length - 1 ? 0.55 : 0.25,
      delay: idx * 0.085,
    });
  });
}

/**
 * Procedural gentle ambient soundscape keyed to the active lesson theme.
 */
export function startThemeAmbient(theme: LessonSoundTheme): void {
  if (!isAmbientEnabled()) return;
  if (activeAmbientTheme === theme && ambientTimer !== null) return;

  stopThemeAmbient();
  const ctx = getAudioContext();
  if (!ctx) return;

  activeAmbientTheme = theme;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, ctx.currentTime);
  master.gain.exponentialRampToValueAtTime(0.032, ctx.currentTime + 0.8);
  master.connect(ctx.destination);
  ambientMasterGain = master;

  // Soft filtered noise bed (waves for lighthouse, midnight room/rain for mystery, airy wind for adventure)
  if (theme === 'lighthouse' || theme === 'mystery' || theme === 'adventure') {
    const bufferSize = ctx.sampleRate * 3;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      output[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = output[i];
      output[i] *= 2.4;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = theme === 'lighthouse' ? 380 : theme === 'mystery' ? 280 : 440;

    const lfo = ctx.createOscillator();
    lfo.frequency.value = theme === 'lighthouse' ? 0.14 : 0.08;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = theme === 'lighthouse' ? 180 : 60;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    noise.connect(filter);
    filter.connect(master);
    noise.start();
    ambientNoiseSource = noise;
  }

  // Periodic subtle thematic harmonic chimes
  const triggerAmbientNote = () => {
    if (!ambientMasterGain || !audioCtx || !isAmbientEnabled()) return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    const scale =
      theme === 'lighthouse'
        ? [293.66, 369.99, 440, 587.33]
        : theme === 'cyber'
        ? [261.63, 329.63, 392, 523.25]
        : theme === 'adventure'
        ? [329.63, 440, 493.88, 659.25]
        : [220, 261.63, 329.63, 392];
    const freq = scale[Math.floor(Math.random() * scale.length)];
    osc.type = theme === 'cyber' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
    osc.connect(g);
    g.connect(ambientMasterGain);
    osc.start(t);
    osc.stop(t + 2.5);
  };

  triggerAmbientNote();
  ambientTimer = window.setInterval(triggerAmbientNote, theme === 'cyber' ? 3600 : 4800);
}

export function stopThemeAmbient(): void {
  if (ambientTimer !== null) {
    clearInterval(ambientTimer);
    ambientTimer = null;
  }
  if (ambientNoiseSource) {
    try {
      ambientNoiseSource.stop();
    } catch {
      // ignore already stopped
    }
    ambientNoiseSource = null;
  }
  if (ambientMasterGain) {
    try {
      ambientMasterGain.disconnect();
    } catch {
      // ignore disconnect
    }
    ambientMasterGain = null;
  }
  activeAmbientTheme = null;
}
