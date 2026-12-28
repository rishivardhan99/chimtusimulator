import { GameSettings } from '../../types/game';

type SoundKey =
  | 'bark_1'
  | 'bark_2'
  | 'bark_3'
  | 'bark_real'
  | 'dog_grunt'
  | 'dog_growl'
  | 'dog_snarl'
  | 'cat_meow'
  | 'footstep'
  | 'footstep_wet'
  | 'thud'
  | 'bucket_clang'
  | 'wood_knock'
  | 'pickup'
  | 'splash'
  | 'scooter_motor';

const SOUND_FILES: Record<SoundKey, string> = {
  bark_1: '/assets/audio/animals/dog_bark_1.wav',
  bark_2: '/assets/audio/animals/dog_bark_2.wav',
  bark_3: '/assets/audio/animals/dog_bark_3.wav',
  bark_real: '/assets/audio/animals/dog_bark_real.ogg',
  dog_grunt: '/assets/audio/animals/dog_grunt.mp3',
  dog_growl: '/assets/audio/animals/dog_growl.ogg',
  dog_snarl: '/assets/audio/animals/dog_snarl.mp3',
  cat_meow: '/assets/audio/animals/cat_meow.ogg',
  footstep: '/assets/audio/interactions/footstep_1.ogg',
  footstep_wet: '/assets/audio/interactions/footstep_wet.ogg',
  thud: '/assets/audio/interactions/thud.ogg',
  bucket_clang: '/assets/audio/interactions/bucket_clang.ogg',
  wood_knock: '/assets/audio/interactions/wood_knock.ogg',
  pickup: '/assets/audio/interactions/pickup.ogg',
  splash: '/assets/audio/interactions/splash.ogg',
  scooter_motor: '/assets/audio/interactions/scooter_motor.mp3',
};

interface BarkSlice {
  buffer: AudioBuffer;
  offset: number;
  duration: number;
}

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private barkSlices: BarkSlice[] = [];
  private loadingStarted = false;
  private ambientSource: AudioBufferSourceNode | null = null;
  private musicSource: AudioBufferSourceNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private settings: GameSettings;
  private unlocked = false;

  constructor(settings: GameSettings) {
    this.settings = { ...settings };
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.ambientGain = this.ctx.createGain();
      this.rainGain = this.ctx.createGain();

      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.ambientGain.connect(this.masterGain);
      this.rainGain.connect(this.ambientGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyVolumes();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.unlocked = true;

    if (!this.loadingStarted) {
      this.loadingStarted = true;
      void this.preloadAll();
    }
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = { ...settings };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain || !this.ambientGain) return;
    const t = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.settings.masterVolume, t, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume, t, 0.04);
    this.musicGain.gain.setTargetAtTime(this.settings.musicVolume * 0.2, t, 0.05);
    this.ambientGain.gain.setTargetAtTime(this.settings.sfxVolume * 0.2, t, 0.05);
  }

  private async loadBuffer(key: string, url: string): Promise<void> {
    if (!this.ctx) return;
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      const arr = await res.arrayBuffer();
      const decoded = await this.ctx.decodeAudioData(arr);
      this.buffers.set(key, decoded);
      if (key === 'bark_real') {
        this.extractBarkSlices(decoded);
      }
    } catch {
      // Fallback synthesis handles missing audio
    }
  }

  private extractBarkSlices(buf: AudioBuffer): void {
    const ch = buf.getChannelData(0);
    const sr = buf.sampleRate;
    const step = Math.floor(sr * 0.04);
    let i = 0;
    while (i < ch.length - step * 4 && this.barkSlices.length < 5) {
      let peak = 0;
      for (let k = i; k < i + step; k++) {
        const a = Math.abs(ch[k]);
        if (a > peak) peak = a;
      }
      if (peak > 0.14) {
        const startSec = Math.max(0, i / sr - 0.02);
        const dur = Math.min(0.38, buf.duration - startSec);
        if (dur > 0.15) {
          this.barkSlices.push({ buffer: buf, offset: startSec, duration: dur });
        }
        i += Math.floor(sr * 0.55);
      } else {
        i += step;
      }
    }
  }

  private async preloadAll(): Promise<void> {
    const entries = Object.entries(SOUND_FILES);
    await Promise.all([
      ...entries.map(([k, url]) => this.loadBuffer(k, url)),
      this.loadBuffer('street_ambience', '/assets/audio/ambient/street_ambience.ogg'),
      this.loadBuffer('rain_loop', '/assets/audio/ambient/rain_loop.ogg'),
      this.loadBuffer('music_loop', '/assets/audio/music/chintu_kalimba_theme.ogg'),
    ]);
    this.startAmbienceAndMusic();
  }

  private startAmbienceAndMusic(): void {
    if (!this.ctx || !this.ambientGain || !this.rainGain || !this.musicGain) return;

    const musicBuf = this.buffers.get('music_loop');
    if (musicBuf && !this.musicSource) {
      const src = this.ctx.createBufferSource();
      src.buffer = musicBuf;
      src.loop = true;
      src.connect(this.musicGain);
      src.start();
      this.musicSource = src;
    }

    const streetBuf = this.buffers.get('street_ambience');
    if (streetBuf && !this.ambientSource) {
      const src = this.ctx.createBufferSource();
      src.buffer = streetBuf;
      src.loop = true;
      src.connect(this.ambientGain);
      src.start();
      this.ambientSource = src;
    }

    const rainBuf = this.buffers.get('rain_loop');
    if (rainBuf && !this.rainSource) {
      const src = this.ctx.createBufferSource();
      src.buffer = rainBuf;
      src.loop = true;
      this.rainGain.gain.value = 0;
      src.connect(this.rainGain);
      src.start();
      this.rainSource = src;
    }
  }

  public setRainLevel(amount: number): void {
    if (!this.ctx || !this.rainGain) return;
    this.rainGain.gain.setTargetAtTime(amount * 0.45, this.ctx.currentTime, 0.4);
  }

  private playBuffer(
    key: SoundKey,
    volume = 0.8,
    pitch = 1,
    pitchJitter = 0.08,
    offset = 0,
    duration?: number
  ): boolean {
    if (!this.unlocked || !this.ctx || !this.sfxGain) return false;
    const buf = this.buffers.get(key);
    if (!buf) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.max(0.5, pitch + (Math.random() - 0.5) * pitchJitter * 2);

    // Subtle warm body filter so animal sounds sit naturally in the 3D scene
    const warm = this.ctx.createBiquadFilter();
    warm.type = 'lowshelf';
    warm.frequency.value = 260;
    warm.gain.value = 3.5;

    const g = this.ctx.createGain();
    g.gain.value = volume;
    src.connect(warm);
    warm.connect(g);
    g.connect(this.sfxGain);
    if (duration !== undefined) {
      src.start(0, offset, duration);
    } else {
      src.start(0, offset);
    }
    return true;
  }

  public playBark(pitch = 1.0, volume = 0.88, doubleBurst = false): void {
    const playOne = (delaySec: number, pMul: number, volMul: number) => {
      if (!this.unlocked || !this.ctx || !this.sfxGain) return;
      const t = this.ctx.currentTime + delaySec;

      // Prefer real extracted bark bursts when available, blended with single-bark slices
      const useReal = this.barkSlices.length > 0 && Math.random() < 0.65;
      if (useReal) {
        const sl = this.barkSlices[Math.floor(Math.random() * this.barkSlices.length)];
        const src = this.ctx.createBufferSource();
        src.buffer = sl.buffer;
        src.playbackRate.value = pitch * pMul * (0.94 + Math.random() * 0.12);

        const bodyBoost = this.ctx.createBiquadFilter();
        bodyBoost.type = 'lowshelf';
        bodyBoost.frequency.value = 280;
        bodyBoost.gain.value = 4.5;

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(volume * volMul, t);
        g.gain.exponentialRampToValueAtTime(0.01, t + sl.duration);

        src.connect(bodyBoost);
        bodyBoost.connect(g);
        g.connect(this.sfxGain);
        src.start(t, sl.offset, sl.duration);
        return;
      }

      const keys: SoundKey[] = ['bark_1', 'bark_2', 'bark_3'];
      const pick = keys[Math.floor(Math.random() * keys.length)];
      if (delaySec === 0) {
        if (!this.playBuffer(pick, volume * volMul, pitch * pMul, 0.08)) {
          this.synthTone(240 * pitch, 130 * pitch, 0.13, 'sawtooth', 0.24);
        }
      } else {
        setTimeout(() => this.playBuffer(pick, volume * volMul, pitch * pMul, 0.08), delaySec * 1000);
      }
    };

    playOne(0, 1.0, 1.0);
    if (doubleBurst) {
      playOne(0.16, 1.08, 0.85);
    }
  }

  public playPuppyYip(): void {
    if (!this.playBuffer('bark_1', 0.48, 1.85, 0.1)) {
      this.synthTone(720, 960, 0.1, 'triangle', 0.16);
    }
  }

  public playGrowl(aggressive = false): void {
    if (aggressive) {
      if (!this.playBuffer('dog_snarl', 0.72, 1.0, 0.08, 0, 0.65)) {
        this.playBuffer('dog_growl', 0.78, 1.0, 0.1);
      }
      return;
    }
    if (!this.playBuffer('dog_growl', 0.76, 1.0, 0.1)) {
      if (!this.playBuffer('dog_grunt', 0.72, 1.0, 0.1)) {
        this.synthTone(115, 78, 0.24, 'sawtooth', 0.2);
      }
    }
  }

  public playBiteSnap(): void {
    this.playBuffer('dog_grunt', 0.8, 1.15, 0.08);
    this.synthTone(340, 95, 0.08, 'triangle', 0.22);
  }

  public playScooterRev(): void {
    if (!this.playBuffer('scooter_motor', 0.42, 1.25, 0.12, 0, 0.9)) {
      this.synthTone(95, 185, 0.35, 'sawtooth', 0.12);
    }
  }

  public playCatMeow(angry = false): void {
    if (!this.playBuffer('cat_meow', angry ? 0.85 : 0.68, angry ? 1.28 : 1.02, 0.1)) {
      this.synthTone(650, angry ? 1050 : 880, 0.25, 'triangle', 0.2);
    }
  }

  public playCowMoo(): void {
    if (!this.unlocked || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(128, t);
    osc.frequency.linearRampToValueAtTime(142, t + 0.28);
    osc.frequency.linearRampToValueAtTime(108, t + 0.95);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, t);
    filter.frequency.linearRampToValueAtTime(480, t + 0.35);
    filter.frequency.linearRampToValueAtTime(240, t + 0.95);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.0);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 1.05);
  }

  public playPigeonFlutter(): void {
    this.synthTone(420, 340, 0.16, 'sine', 0.12, 0);
    this.synthTone(440, 380, 0.14, 'sine', 0.1, 0.14);
    for (let i = 0; i < 4; i++) {
      this.synthTone(190, 95, 0.045, 'triangle', 0.11, i * 0.07);
    }
  }

  public playHumanShout(
    tone: 'angry' | 'startled' | 'friendly' | 'panic' = 'angry',
    voiceScale = 1.0
  ): void {
    if (!this.unlocked || !this.ctx || !this.sfxGain) return;
    if (tone === 'angry') {
      this.playFormantVoice(155 * voiceScale, 215 * voiceScale, 0.15, 820 * voiceScale, 0);
      this.playFormantVoice(195 * voiceScale, 138 * voiceScale, 0.22, 1020 * voiceScale, 0.17);
    } else if (tone === 'panic') {
      this.playFormantVoice(260 * voiceScale, 420 * voiceScale, 0.16, 1240 * voiceScale, 0);
      this.playFormantVoice(380 * voiceScale, 290 * voiceScale, 0.18, 1180 * voiceScale, 0.15);
    } else if (tone === 'startled') {
      this.playFormantVoice(230 * voiceScale, 355 * voiceScale, 0.12, 1080 * voiceScale, 0);
    } else {
      this.synthTone(460 * voiceScale, 590 * voiceScale, 0.12, 'sine', 0.11, 0);
      this.synthTone(610 * voiceScale, 730 * voiceScale, 0.12, 'sine', 0.11, 0.13);
    }
  }

  private playFormantVoice(
    fStart: number,
    fEnd: number,
    dur: number,
    formantHz: number,
    delay: number
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const bp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(fStart, t);
    osc.frequency.exponentialRampToValueAtTime(fEnd, t + dur);
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(formantHz, t);
    bp.Q.value = 3.5;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  public playDogRomance(): void {
    if (!this.unlocked || !this.ctx || !this.sfxGain) return;
    this.playBark(1.45, 0.45);
    setTimeout(() => this.playPuppyYip(), 190);
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
    notes.forEach((n, idx) => {
      this.synthTone(n, n * 1.02, 0.24, 'sine', 0.18, idx * 0.09);
    });
  }

  public playHurt(): void {
    this.synthTone(360, 140, 0.22, 'sawtooth', 0.22);
    this.playImpact('thud', 0.75);
  }

  public playFootstep(wet = false, sprint = false): void {
    const key = wet ? 'footstep_wet' : 'footstep';
    this.playBuffer(key, sprint ? 0.3 : 0.18, sprint ? 1.18 : 1.0, 0.12);
  }

  public playImpact(kind: 'thud' | 'bucket' | 'wood' = 'thud', volume = 0.65): void {
    const key: SoundKey =
      kind === 'bucket' ? 'bucket_clang' : kind === 'wood' ? 'wood_knock' : 'thud';
    if (!this.playBuffer(key, volume, 1.0, 0.15)) {
      this.synthTone(160, 70, 0.16, 'square', 0.2);
    }
  }

  public playPickup(): void {
    if (!this.playBuffer('pickup', 0.6, 1.1, 0.08)) {
      this.synthTone(440, 680, 0.1, 'sine', 0.2);
    }
  }

  public playSplash(): void {
    this.playBuffer('splash', 0.55, 1.0, 0.15);
  }

  public playJump(): void {
    this.synthTone(240, 460, 0.14, 'sine', 0.18);
  }

  public playEat(): void {
    if (!this.unlocked || !this.ctx || !this.sfxGain) return;
    for (let i = 0; i < 3; i++) {
      this.synthTone(220 + i * 35, 130, 0.07, 'triangle', 0.18, i * 0.09);
    }
  }

  public playHowl(): void {
    if (!this.unlocked || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.35);
    osc.frequency.exponentialRampToValueAtTime(340, t + 1.05);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.28, t + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 1.15);
  }

  public playWhine(): void {
    this.synthTone(620, 410, 0.28, 'sine', 0.15);
  }

  public playAutoHorn(): void {
    if (!this.unlocked || !this.ctx || !this.sfxGain) return;
    this.synthHornPulse(460, 0.12, 0);
    this.synthHornPulse(490, 0.16, 0.16);
  }

  public playWhistle(): void {
    if (!this.unlocked || !this.ctx || !this.sfxGain) return;
    this.synthTone(2250, 2600, 0.18, 'sine', 0.14, 0);
    this.synthTone(2550, 2100, 0.22, 'sine', 0.14, 0.2);
  }

  public playMissionComplete(): void {
    if (!this.unlocked || !this.ctx || !this.sfxGain) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.synthTone(n, n * 1.01, 0.18, 'triangle', 0.22, idx * 0.1);
    });
  }

  public playUiClick(): void {
    this.synthTone(520, 620, 0.05, 'sine', 0.1);
  }

  private synthHornPulse(freq: number, dur: number, delay: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime + delay;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc1.type = 'sawtooth';
    osc2.type = 'square';
    osc1.frequency.setValueAtTime(freq, t);
    osc2.frequency.setValueAtTime(freq * 1.25, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.14, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc1.connect(g);
    osc2.connect(g);
    g.connect(this.sfxGain);
    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + dur + 0.02);
    osc2.stop(t + dur + 0.02);
  }

  private synthTone(
    startFreq: number,
    endFreq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    delay = 0
  ): void {
    if (!this.unlocked || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, startFreq), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + dur);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  public dispose(): void {
    try {
      this.musicSource?.stop();
      this.ambientSource?.stop();
      this.rainSource?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore
    }
  }
}
