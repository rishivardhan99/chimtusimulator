import { AreaId, GameSettings, MusicMood, TimeOfDay } from '../../types/game';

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
  | 'scooter_motor'
  | 'bike_horn'
  | 'eat_crunch';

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
  bike_horn: '/assets/audio/interactions/bike_horn.ogg',
  eat_crunch: '/assets/audio/interactions/eat_crunch.ogg',
};

const MUSIC_FILES: Record<MusicMood, string> = {
  neighbourhood: '/assets/audio/music/neighbourhood_theme.mp3',
  mischief: '/assets/audio/music/mischief_theme.mp3',
  chase: '/assets/audio/music/chase_theme.ogg',
  peaceful: '/assets/audio/music/peaceful_theme.ogg',
  celebration: '/assets/audio/music/celebration_theme.ogg',
};

interface AudioSlice {
  buffer: AudioBuffer;
  offset: number;
  duration: number;
}

interface MusicDeck {
  mood: MusicMood;
  source: AudioBufferSourceNode;
  gain: GainNode;
}

export class AudioManager {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicBusGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private dialogueGain: GainNode | null = null;

  private streetGain: GainNode | null = null;
  private birdsGain: GainNode | null = null;
  private trafficGain: GainNode | null = null;
  private rainGain: GainNode | null = null;

  private buffers = new Map<string, AudioBuffer>();
  private loadingKeys = new Set<string>();
  private barkSlices: AudioSlice[] = [];
  private crunchSlices: AudioSlice[] = [];

  private activeDeck: MusicDeck | null = null;
  private fadingDecks: MusicDeck[] = [];
  private currentMood: MusicMood = 'neighbourhood';
  private lastMoodSwitchTime = 0;
  private celebrationLockUntil = 0;
  private musicDuckUntil = 0;

  private streetSource: AudioBufferSourceNode | null = null;
  private birdsSource: AudioBufferSourceNode | null = null;
  private trafficSource: AudioBufferSourceNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;

  private cooldowns = new Map<string, number>();
  private settings: GameSettings;
  private unlocked = false;
  private loadingStarted = false;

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

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.01;
      this.compressor.release.value = 0.18;

      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicBusGain = this.ctx.createGain();
      this.ambientGain = this.ctx.createGain();
      this.dialogueGain = this.ctx.createGain();

      this.streetGain = this.ctx.createGain();
      this.birdsGain = this.ctx.createGain();
      this.trafficGain = this.ctx.createGain();
      this.rainGain = this.ctx.createGain();

      this.streetGain.gain.value = 0;
      this.birdsGain.gain.value = 0;
      this.trafficGain.gain.value = 0;
      this.rainGain.gain.value = 0;

      this.streetGain.connect(this.ambientGain);
      this.birdsGain.connect(this.ambientGain);
      this.trafficGain.connect(this.ambientGain);
      this.rainGain.connect(this.ambientGain);

      this.sfxGain.connect(this.masterGain);
      this.musicBusGain.connect(this.masterGain);
      this.ambientGain.connect(this.masterGain);
      this.dialogueGain.connect(this.masterGain);

      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);
      this.applyVolumes();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.unlocked = true;

    if (!this.loadingStarted) {
      this.loadingStarted = true;
      void this.preloadCoreAndMusic();
    }
  }

  public updateSettings(settings: GameSettings): void {
    const prevMusicOn = this.settings.musicEnabled;
    this.settings = { ...settings };
    this.applyVolumes();
    if (this.unlocked && !prevMusicOn && this.settings.musicEnabled && !this.activeDeck) {
      void this.switchMusicMood(this.currentMood, true);
    }
  }

  private applyVolumes(): void {
    if (
      !this.ctx ||
      !this.masterGain ||
      !this.sfxGain ||
      !this.musicBusGain ||
      !this.ambientGain ||
      !this.dialogueGain
    ) {
      return;
    }
    const t = this.ctx.currentTime;
    const isDucked = performance.now() < this.musicDuckUntil;
    const musicMul = this.settings.musicEnabled ? (isDucked ? 0.55 : 1.0) : 0;

    this.masterGain.gain.setTargetAtTime(this.settings.masterVolume, t, 0.08);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume, t, 0.06);
    // Keep music tasteful and pleasant, never overpowering ambience/gameplay
    this.musicBusGain.gain.setTargetAtTime(this.settings.musicVolume * 0.42 * musicMul, t, 0.25);
    this.ambientGain.gain.setTargetAtTime(this.settings.ambientVolume * 0.38, t, 0.2);
    this.dialogueGain.gain.setTargetAtTime(this.settings.dialogueVolume * 0.45, t, 0.06);
  }

  private canPlay(tag: string, minIntervalMs: number): boolean {
    const now = performance.now();
    const nextAllowed = this.cooldowns.get(tag) ?? 0;
    if (now < nextAllowed) return false;
    this.cooldowns.set(tag, now + minIntervalMs);
    return true;
  }

  private async loadBuffer(key: string, url: string): Promise<AudioBuffer | null> {
    if (!this.ctx) return null;
    const existing = this.buffers.get(key);
    if (existing) return existing;
    if (this.loadingKeys.has(key)) return null;
    this.loadingKeys.add(key);

    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const decoded = await this.ctx.decodeAudioData(arr);
      this.buffers.set(key, decoded);
      if (key === 'bark_real') this.extractSlices(decoded, this.barkSlices, 0.14, 0.38, 0.55, 5);
      if (key === 'eat_crunch') this.extractSlices(decoded, this.crunchSlices, 0.08, 0.55, 0.75, 4);
      return decoded;
    } catch {
      return null;
    } finally {
      this.loadingKeys.delete(key);
    }
  }

  private extractSlices(
    buf: AudioBuffer,
    target: AudioSlice[],
    threshold: number,
    maxDur: number,
    gapSec: number,
    limit: number
  ): void {
    const ch = buf.getChannelData(0);
    const sr = buf.sampleRate;
    const step = Math.floor(sr * 0.04);
    let i = 0;
    while (i < ch.length - step * 4 && target.length < limit) {
      let peak = 0;
      for (let k = i; k < i + step; k++) {
        const a = Math.abs(ch[k]);
        if (a > peak) peak = a;
      }
      if (peak > threshold) {
        const startSec = Math.max(0, i / sr - 0.02);
        const dur = Math.min(maxDur, buf.duration - startSec);
        if (dur > 0.14) {
          target.push({ buffer: buf, offset: startSec, duration: dur });
        }
        i += Math.floor(sr * gapSec);
      } else {
        i += step;
      }
    }
  }

  private async preloadCoreAndMusic(): Promise<void> {
    const sfxPromises = Object.entries(SOUND_FILES).map(([k, url]) => this.loadBuffer(k, url));
    const ambPromises = [
      this.loadBuffer('street_ambience', '/assets/audio/ambient/street_ambience.ogg'),
      this.loadBuffer('park_birds', '/assets/audio/ambient/park_birds.ogg'),
      this.loadBuffer('traffic_soft', '/assets/audio/ambient/traffic_soft.ogg'),
      this.loadBuffer('rain_loop', '/assets/audio/ambient/rain_loop.ogg'),
    ];
    // Load daytime music first for fast startup, then background-load secondary moods
    await this.loadBuffer('music_neighbourhood', MUSIC_FILES.neighbourhood);
    void this.switchMusicMood('neighbourhood', true);

    await Promise.all([...sfxPromises, ...ambPromises]);
    this.startAmbientBeds();

    // Background load secondary themes cleanly without competing audio bursts
    for (const mood of ['peaceful', 'mischief', 'chase', 'celebration'] as MusicMood[]) {
      void this.loadBuffer(`music_${mood}`, MUSIC_FILES[mood]);
    }
  }

  private startAmbientBeds(): void {
    if (!this.ctx) return;
    const attachLoop = (key: string, dest: GainNode | null): AudioBufferSourceNode | null => {
      if (!this.ctx || !dest) return null;
      const buf = this.buffers.get(key);
      if (!buf) return null;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(dest);
      src.start(0, Math.random() * Math.max(0.1, buf.duration * 0.5));
      return src;
    };

    if (!this.streetSource) this.streetSource = attachLoop('street_ambience', this.streetGain);
    if (!this.birdsSource) this.birdsSource = attachLoop('park_birds', this.birdsGain);
    if (!this.trafficSource) this.trafficSource = attachLoop('traffic_soft', this.trafficGain);
    if (!this.rainSource) this.rainSource = attachLoop('rain_loop', this.rainGain);
  }

  public updateEnvironmentMix(area: AreaId, timeOfDay: TimeOfDay, rainAmount: number): void {
    if (!this.ctx || !this.streetGain || !this.birdsGain || !this.trafficGain || !this.rainGain) return;
    const t = this.ctx.currentTime;

    const birdsTarget =
      area === 'park'
        ? timeOfDay === 'night'
          ? 0.08
          : 0.55
        : area === 'colony' && timeOfDay !== 'night'
        ? 0.28
        : 0.05;

    const trafficTarget =
      area === 'main_road'
        ? 0.48
        : area === 'market' || area === 'chicken_centre'
        ? 0.2
        : area === 'chai_bandi'
        ? 0.14
        : 0.02;

    const streetTarget =
      area === 'chai_bandi' || area === 'market' || area === 'chicken_centre'
        ? 0.28
        : area === 'colony'
        ? 0.12
        : 0.05;

    this.birdsGain.gain.setTargetAtTime(birdsTarget, t, 0.9);
    this.trafficGain.gain.setTargetAtTime(trafficTarget, t, 0.9);
    this.streetGain.gain.setTargetAtTime(streetTarget, t, 0.9);
    this.rainGain.gain.setTargetAtTime(rainAmount * 0.42, t, 0.6);

    // Refresh duck recovery cleanly when timer expires
    if (this.musicDuckUntil > 0 && performance.now() > this.musicDuckUntil) {
      this.musicDuckUntil = 0;
      this.applyVolumes();
    }
  }

  public setRainLevel(amount: number): void {
    if (!this.ctx || !this.rainGain) return;
    this.rainGain.gain.setTargetAtTime(amount * 0.42, this.ctx.currentTime, 0.5);
  }

  public updateMusicMood(mood: MusicMood, force = false): void {
    const now = performance.now();
    if (!force && now < this.celebrationLockUntil) return;
    if (mood === this.currentMood && this.activeDeck) return;

    const minHoldMs = mood === 'chase' || mood === 'celebration' ? 1200 : 8500;
    if (!force && now - this.lastMoodSwitchTime < minHoldMs) return;

    void this.switchMusicMood(mood, force);
  }

  public triggerCelebrationMusic(durSec = 7.5): void {
    this.celebrationLockUntil = performance.now() + durSec * 1000;
    void this.switchMusicMood('celebration', true);
  }

  public duckMusic(durSec = 2.4): void {
    this.musicDuckUntil = Math.max(this.musicDuckUntil, performance.now() + durSec * 1000);
    this.applyVolumes();
  }

  private async switchMusicMood(mood: MusicMood, immediate = false): Promise<void> {
    if (!this.unlocked || !this.ctx || !this.musicBusGain) return;
    this.currentMood = mood;
    this.lastMoodSwitchTime = performance.now();

    const buf =
      this.buffers.get(`music_${mood}`) ??
      (await this.loadBuffer(`music_${mood}`, MUSIC_FILES[mood])) ??
      this.buffers.get('music_neighbourhood');
    if (!buf || !this.ctx || !this.musicBusGain) return;

    // Abort if mood already changed while async fetch finished
    if (this.currentMood !== mood && !immediate) return;
    if (this.activeDeck?.mood === mood) return;

    const t = this.ctx.currentTime;
    const fadeOutSec = immediate ? 0.65 : 1.8;
    const fadeInSec = immediate ? 0.9 : 1.8;

    if (this.activeDeck) {
      const old = this.activeDeck;
      this.fadingDecks.push(old);
      old.gain.gain.cancelScheduledValues(t);
      old.gain.gain.setValueAtTime(old.gain.gain.value, t);
      old.gain.gain.linearRampToValueAtTime(0.0001, t + fadeOutSec);
      setTimeout(() => {
        try {
          old.source.stop();
          old.source.disconnect();
          old.gain.disconnect();
        } catch {
          // Ignore
        }
        this.fadingDecks = this.fadingDecks.filter((d) => d !== old);
      }, (fadeOutSec + 0.25) * 1000);
    }

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(1.0, t + fadeInSec);
    gain.connect(this.musicBusGain);

    const source = this.ctx.createBufferSource();
    source.buffer = buf;
    source.loop = true;
    source.connect(gain);
    source.start(t);

    this.activeDeck = { mood, source, gain };
  }

  private playBuffer(
    key: SoundKey,
    volume = 0.72,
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

    const warm = this.ctx.createBiquadFilter();
    warm.type = 'lowshelf';
    warm.frequency.value = 260;
    warm.gain.value = 3.0;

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

  public playBark(pitch = 1.0, volume = 0.82, doubleBurst = false): void {
    if (!this.canPlay('bark', 190)) return;
    const playOne = (delaySec: number, pMul: number, volMul: number) => {
      if (!this.unlocked || !this.ctx || !this.sfxGain) return;
      const t = this.ctx.currentTime + delaySec;

      if (this.barkSlices.length > 0 && Math.random() < 0.7) {
        const sl = this.barkSlices[Math.floor(Math.random() * this.barkSlices.length)];
        const src = this.ctx.createBufferSource();
        src.buffer = sl.buffer;
        src.playbackRate.value = pitch * pMul * (0.94 + Math.random() * 0.12);

        const bodyBoost = this.ctx.createBiquadFilter();
        bodyBoost.type = 'lowshelf';
        bodyBoost.frequency.value = 280;
        bodyBoost.gain.value = 4.0;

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
        this.playBuffer(pick, volume * volMul, pitch * pMul, 0.08);
      } else {
        setTimeout(() => this.playBuffer(pick, volume * volMul, pitch * pMul, 0.08), delaySec * 1000);
      }
    };

    playOne(0, 1.0, 1.0);
    if (doubleBurst) {
      playOne(0.17, 1.08, 0.8);
    }
  }

  public playGrowl(aggressive = false): void {
    if (!this.canPlay('growl', 700)) return;
    if (aggressive) {
      this.playBuffer('dog_snarl', 0.58, 1.0, 0.08, 0, 0.55);
    } else {
      if (!this.playBuffer('dog_growl', 0.65, 1.0, 0.1)) {
        this.playBuffer('dog_grunt', 0.6, 1.0, 0.1);
      }
    }
  }

  public playPlayfulYip(): void {
    if (!this.canPlay('yip', 450)) return;
    this.playBuffer('bark_1', 0.44, 1.55, 0.12);
  }

  public playScooterPass(): void {
    if (!this.canPlay('scooter', 1800)) return;
    this.playBuffer('scooter_motor', 0.28, 1.15, 0.1, 0, 0.85);
  }

  public playCatMeow(angry = false): void {
    if (!this.canPlay('meow', 1200)) return;
    this.playBuffer('cat_meow', angry ? 0.65 : 0.52, angry ? 1.18 : 0.98, 0.08);
  }

  public playCowMoo(): void {
    if (!this.canPlay('moo', 4500)) return;
    if (!this.unlocked || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(118, t);
    osc.frequency.linearRampToValueAtTime(132, t + 0.3);
    osc.frequency.linearRampToValueAtTime(102, t + 0.95);
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.16);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.0);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 1.05);
  }

  public playPigeonFlutter(): void {
    if (!this.canPlay('pigeon', 1500)) return;
    for (let i = 0; i < 4; i++) {
      this.playSoftPulse(180 + i * 20, 95, 0.055, 'triangle', 0.08, i * 0.065, this.sfxGain);
    }
  }

  /**
   * Non-robotic subtle narrative/reaction cue (replaces crude formant voice synthesis).
   * Pairs cleanly with expressive NPC animations and dialogue subtitles.
   */
  public playReactionCue(mood: 'angry' | 'friendly' | 'funny' | 'curious' | 'calm' = 'funny'): void {
    if (!this.canPlay(`cue_${mood}`, 900)) return;
    if (!this.unlocked || !this.ctx || !this.dialogueGain) return;

    if (mood === 'friendly') {
      this.playSoftPulse(523.25, 659.25, 0.12, 'sine', 0.14, 0, this.dialogueGain);
      this.playSoftPulse(659.25, 783.99, 0.13, 'sine', 0.12, 0.09, this.dialogueGain);
    } else if (mood === 'curious') {
      this.playSoftPulse(392, 523.25, 0.11, 'triangle', 0.12, 0, this.dialogueGain);
    } else if (mood === 'angry') {
      this.playSoftPulse(330, 246.94, 0.12, 'triangle', 0.14, 0, this.dialogueGain);
      this.playSoftPulse(246.94, 220, 0.12, 'triangle', 0.12, 0.09, this.dialogueGain);
    } else if (mood === 'funny') {
      this.playSoftPulse(440, 587.33, 0.09, 'sine', 0.12, 0, this.dialogueGain);
    } else {
      this.playSoftPulse(349.23, 392, 0.14, 'sine', 0.1, 0, this.dialogueGain);
    }
  }

  /** Compatibility alias forwarding to tasteful dialogue reaction cue (never synthetic voice). */
  public playHumanShout(
    tone: 'angry' | 'startled' | 'friendly' | 'panic' = 'angry',
    _voiceScale = 1.0
  ): void {
    const mood =
      tone === 'friendly'
        ? 'friendly'
        : tone === 'startled'
        ? 'curious'
        : tone === 'panic'
        ? 'funny'
        : 'angry';
    this.playReactionCue(mood);
  }

  /** Soft, infrequent, natural horn using CC0 horn audio with strict global cooldown (never spams). */
  public playAutoHorn(isScooterOrBike = false): void {
    if (!this.canPlay('vehicle_horn', isScooterOrBike ? 5000 : 14000)) return;
    if (isScooterOrBike) {
      this.playBuffer('bike_horn', 0.34, 1.05, 0.06, 0, 0.42);
    } else {
      // Slightly pitched down natural bulb horn smoothed with warm filter so it never grates
      this.playBuffer('bike_horn', 0.28, 0.72, 0.05, 0, 0.48);
    }
  }

  public playHurt(): void {
    if (!this.canPlay('hurt', 450)) return;
    this.playBuffer('thud', 0.55, 0.9, 0.08);
    this.playBuffer('dog_grunt', 0.45, 1.25, 0.08);
  }

  public playFootstep(wet = false, sprint = false): void {
    if (!this.canPlay('step', sprint ? 160 : 230)) return;
    const key = wet ? 'footstep_wet' : 'footstep';
    this.playBuffer(key, sprint ? 0.22 : 0.13, sprint ? 1.15 : 0.98, 0.1);
  }

  public playImpact(kind: 'thud' | 'bucket' | 'wood' = 'thud', volume = 0.52): void {
    if (!this.canPlay(`impact_${kind}`, 220)) return;
    const key: SoundKey =
      kind === 'bucket' ? 'bucket_clang' : kind === 'wood' ? 'wood_knock' : 'thud';
    this.playBuffer(key, volume, 1.0, 0.12);
  }

  public playPickup(): void {
    if (!this.canPlay('pickup', 180)) return;
    this.playBuffer('pickup', 0.48, 1.08, 0.06);
  }

  public playSplash(): void {
    if (!this.canPlay('splash', 350)) return;
    this.playBuffer('splash', 0.48, 1.0, 0.12);
  }

  public playJump(): void {
    if (!this.canPlay('jump', 260)) return;
    this.playSoftPulse(250, 410, 0.11, 'sine', 0.12, 0, this.sfxGain);
  }

  public playEat(): void {
    if (!this.canPlay('eat', 350)) return;
    if (this.crunchSlices.length > 0 && this.ctx && this.sfxGain) {
      const sl = this.crunchSlices[Math.floor(Math.random() * this.crunchSlices.length)];
      this.playBuffer('eat_crunch', 0.65, 1.0, 0.1, sl.offset, sl.duration);
      return;
    }
    this.playBuffer('wood_knock', 0.4, 1.35, 0.12);
  }

  public playHowl(): void {
    if (!this.canPlay('howl', 1400)) return;
    if (!this.unlocked || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(270, t);
    osc.frequency.exponentialRampToValueAtTime(480, t + 0.35);
    osc.frequency.exponentialRampToValueAtTime(325, t + 1.05);
    filter.type = 'lowpass';
    filter.frequency.value = 1100;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.2, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 1.15);
  }

  public playWhine(): void {
    if (!this.canPlay('whine', 800)) return;
    this.playSoftPulse(560, 390, 0.22, 'sine', 0.1, 0, this.sfxGain);
  }

  public playWhistle(): void {
    if (!this.canPlay('whistle', 1800)) return;
    this.playSoftPulse(2150, 2450, 0.13, 'sine', 0.08, 0, this.sfxGain);
    this.playSoftPulse(2400, 2000, 0.15, 'sine', 0.08, 0.15, this.sfxGain);
  }

  public playMissionComplete(): void {
    if (!this.canPlay('mission', 1200)) return;
    this.duckMusic(3.0);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playSoftPulse(n, n * 1.005, 0.19, 'triangle', 0.15, idx * 0.09, this.dialogueGain);
    });
  }

  public playUiClick(): void {
    if (!this.canPlay('ui', 90)) return;
    this.playSoftPulse(540, 660, 0.045, 'sine', 0.07, 0, this.sfxGain);
  }

  private playSoftPulse(
    startFreq: number,
    endFreq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    delay: number,
    dest: GainNode | null
  ): void {
    if (!this.unlocked || !this.ctx || !dest) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(50, startFreq), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(50, endFreq), t + dur);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  public dispose(): void {
    try {
      this.activeDeck?.source.stop();
      for (const d of this.fadingDecks) d.source.stop();
      this.streetSource?.stop();
      this.birdsSource?.stop();
      this.trafficSource?.stop();
      this.rainSource?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore
    }
  }
}
