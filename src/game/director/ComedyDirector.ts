import * as THREE from 'three';
import { COMEDY_NOTIFICATIONS } from '../../data/comedy';
import { AreaId, SubtitleCue } from '../../types/game';
import { NPCManager } from '../npcs/NPCManager';

export type ChainId =
  | 'chain_a_chicken_disaster'
  | 'chain_b_slipper_conspiracy'
  | 'chain_c_tomato_incident'
  | 'chain_d_biscuit_negotiation'
  | 'chain_e_cow_parliament'
  | 'chain_f_cat_masterplan'
  | 'chain_g_park_disaster'
  | 'chain_h_sleeping_legend';

export interface DirectorHooks {
  onCaption: (caption: string | null) => void;
  onBanner: (title: string, body: string, kind: 'comedy') => void;
  onSubtitle: (cue: SubtitleCue, dur?: number) => void;
  onSpawnRollingTomatoes: (origin: THREE.Vector3) => void;
  onSpawnStreetSnack: (kind: 'biscuit' | 'chicken', pos: THREE.Vector3, area: AreaId) => void;
  onAwardCategory: (category: 'mischief' | 'friendship' | 'exploration', rep: number) => void;
}

export class ComedyDirector {
  private globalChainCd = 10;
  private passiveEventTimer = 24;
  private passiveIndex = 0;
  private chainCooldowns = new Map<ChainId, number>();
  private recentHistory: ChainId[] = [];
  private activeCaption: string | null = null;
  private captionTimer = 0;
  private hooks: DirectorHooks;

  constructor(hooks: DirectorHooks) {
    this.hooks = hooks;
  }

  public getCaption(): string | null {
    return this.activeCaption;
  }

  private canRunChain(id: ChainId): boolean {
    if (this.globalChainCd > 0) return false;
    if ((this.chainCooldowns.get(id) ?? 0) > 0) return false;
    if (this.recentHistory[this.recentHistory.length - 1] === id) return false;
    return true;
  }

  private recordChain(id: ChainId, caption: string, cooldownSec = 32): void {
    this.globalChainCd = 9;
    this.chainCooldowns.set(id, cooldownSec);
    this.recentHistory.push(id);
    if (this.recentHistory.length > 6) this.recentHistory.shift();
    this.activeCaption = caption;
    this.captionTimer = 6.5;
    this.hooks.onCaption(caption);
  }

  public onChickenStolen(pos: THREE.Vector3, npcs: NPCManager): void {
    if (!this.canRunChain('chain_a_chicken_disaster')) return;
    this.recordChain(
      'chain_a_chicken_disaster',
      'Chicken Disaster: Babu chasing, crates rattling, opportunistic dogs assembling.'
    );
    this.hooks.onBanner(
      COMEDY_NOTIFICATIONS.crumbFelony.title,
      COMEDY_NOTIFICATIONS.crumbFelony.body,
      'comedy'
    );
    this.hooks.onAwardCategory('mischief', 8);

    // Opportunistic street dog sprints near Chicken Centre smelling fallen scraps!
    const dog = npcs.dogs.find((d) => d.id === 'kaalu' || !d.following);
    if (dog && dog.state !== 'race') {
      dog.state = 'play';
      dog.stateTimer = 3.0;
      dog.homePos.set(pos.x + 2, 0, pos.z + 2);
    }
  }

  public onSlipperStolen(): void {
    if (!this.canRunChain('chain_b_slipper_conspiracy')) return;
    this.recordChain(
      'chain_b_slipper_conspiracy',
      'Shanti Colony: Three suspects. One slipper. Zero evidence.'
    );
    this.hooks.onBanner(
      COMEDY_NOTIFICATIONS.slipperInvestigation.title,
      COMEDY_NOTIFICATIONS.slipperInvestigation.body,
      'comedy'
    );
  }

  public onMarketBasketBumped(origin: THREE.Vector3, npcs: NPCManager): void {
    this.hooks.onSpawnRollingTomatoes(origin);
    npcs.triggerVendorTomatoReaction(origin);
    if (!this.canRunChain('chain_c_tomato_incident')) return;
    this.recordChain(
      'chain_c_tomato_incident',
      'Local dog accidentally launches vegetable-market IPL.'
    );
    npcs.triggerCatFishSteal(new THREE.Vector3(23.5, 0, 15.2));
    this.hooks.onSubtitle(
      {
        speaker: 'Sabzi Subbarao',
        text: 'AYYAYYAYYO! NAA TOMATOES! Wait—did the cat just take a fish?!',
        mood: 'angry',
        priority: 3,
      },
      4.5
    );
  }

  public onBiscuitNegotiation(origin: THREE.Vector3): void {
    if (!this.canRunChain('chain_d_biscuit_negotiation')) return;
    this.recordChain(
      'chain_d_biscuit_negotiation',
      'Biscuit Diplomacy: One dog begs, everyone else claims a commission.'
    );
    this.hooks.onSpawnStreetSnack('biscuit', origin, 'chai_bandi');
    this.hooks.onBanner(
      COMEDY_NOTIFICATIONS.rajuFaith.title,
      COMEDY_NOTIFICATIONS.rajuFaith.body,
      'comedy'
    );
  }

  public onCatChallengeEvent(npcs: NPCManager): void {
    if (!this.canRunChain('chain_f_cat_masterplan')) return;
    const billi = npcs.cats.find((c) => c.id === 'cat_billi');
    if (!billi) return;
    this.recordChain(
      'chain_f_cat_masterplan',
      "The Cat's Master Plan: Step 1: Sit high. Step 2: Judge dog."
    );
  }

  public onParkBallDisaster(ballPos: THREE.Vector3, npcs: NPCManager): void {
    if (!this.canRunChain('chain_g_park_disaster')) return;
    this.recordChain(
      'chain_g_park_disaster',
      'Park Disaster: Munna chasing ball, Sheru chasing Munna, Chintu taking bows.'
    );
    for (const d of npcs.dogs) {
      if (d.id === 'sheru' || d.id === 'bruno') {
        d.state = 'play';
        d.stateTimer = 2.6;
        d.yaw = Math.atan2(ballPos.x - d.position.x, ballPos.z - d.position.z);
      }
    }
  }

  public onSleepingInPublic(area: AreaId): void {
    if (!this.canRunChain('chain_h_sleeping_legend')) return;
    this.recordChain(
      'chain_h_sleeping_legend',
      'The Sleeping Legend: Humans perplexed. Nap schedule undefeated.'
    );
    if (area === 'chai_bandi' || area === 'colony' || area === 'main_road') {
      this.hooks.onBanner(
        COMEDY_NOTIFICATIONS.perfectNap.title,
        COMEDY_NOTIFICATIONS.perfectNap.body,
        'comedy'
      );
    }
  }

  public update(
    dt: number,
    area: AreaId,
    activeChases: number,
    isSleeping: boolean,
    playerPos: THREE.Vector3,
    npcs: NPCManager
  ): void {
    this.globalChainCd = Math.max(0, this.globalChainCd - dt);
    for (const [k, v] of this.chainCooldowns.entries()) {
      if (v > 0) this.chainCooldowns.set(k, Math.max(0, v - dt));
    }

    if (this.captionTimer > 0) {
      this.captionTimer -= dt;
      if (this.captionTimer <= 0) {
        this.activeCaption = null;
        this.hooks.onCaption(null);
      }
    }

    if (activeChases > 0 || isSleeping) return;

    this.passiveEventTimer -= dt;
    if (this.passiveEventTimer <= 0) {
      this.passiveEventTimer = 26 + Math.random() * 12;
      this.triggerContextualStreetScene(area, playerPos, npcs);
    }
  }

  private triggerContextualStreetScene(
    area: AreaId,
    playerPos: THREE.Vector3,
    npcs: NPCManager
  ): void {
    const slot = this.passiveIndex % 4;
    this.passiveIndex++;

    if (slot === 0 && this.canRunChain('chain_e_cow_parliament') && npcs.triggerCowRoadblock()) {
      this.recordChain(
        'chain_e_cow_parliament',
        'Cow Parliament Adjourned: Lakshmi calmly audits MG Bazaar traffic.'
      );
      this.hooks.onSubtitle(
        {
          speaker: 'Lakshmi the Cow',
          text: 'I have achieved inner peace. They have not.',
          mood: 'calm',
          priority: 2,
        },
        4.2
      );
      return;
    }

    if (slot === 1 && (area === 'main_road' || area === 'market')) {
      this.hooks.onSpawnStreetSnack(
        'chicken',
        new THREE.Vector3(playerPos.x + 2.5, 0, playerPos.z - 2.0),
        area
      );
      this.hooks.onSubtitle(
        {
          speaker: 'Auto Pavan',
          text: 'Arrey! Somebody dropped a hot tandoori parcel near the zebra crossing!',
          mood: 'funny',
          priority: 2,
        },
        3.8
      );
      return;
    }

    if (slot === 2) {
      const giver = npcs.triggerFriendlyBiscuitShower(playerPos);
      if (giver) {
        this.hooks.onSpawnStreetSnack('biscuit', giver, area);
        return;
      }
    }

    if (area === 'chicken_centre') {
      npcs.triggerBabuComedyMonologue();
    } else {
      this.onCatChallengeEvent(npcs);
    }
  }
}
