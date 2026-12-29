import { DogEmote } from '../../types/game';

export interface InputSnapshot {
  moveX: number;
  moveZ: number;
  sprint: boolean;
  sneak: boolean;
  jumpPressed: boolean;
  interactPressed: boolean;
  dropPressed: boolean;
  barkPressed: boolean;
  playPressed: boolean;
  markPressed: boolean;
  howlPressed: boolean;
  sniffPressed: boolean;
  unfollowPressed: boolean;
  pausePressed: boolean;
  toggleWheelPressed: boolean;
  emotePressed: DogEmote | null;
  lookDeltaX: number;
  lookDeltaY: number;
  zoomDelta: number;
}

export class InputManager {
  private keys = new Set<string>();
  private queued = {
    jump: false,
    interact: false,
    drop: false,
    bark: false,
    play: false,
    mark: false,
    howl: false,
    sniff: false,
    unfollow: false,
    pause: false,
    toggleWheel: false,
    emote: null as DogEmote | null,
  };
  private sneakToggled = false;
  private lookDeltaX = 0;
  private lookDeltaY = 0;
  private zoomDelta = 0;
  private isDragging = false;
  private hasHoverRef = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private mobileMoveX = 0;
  private mobileMoveZ = 0;
  private mobileSprint = false;
  private pointerLocked = false;
  private targetElement: HTMLElement | null = null;
  private active = false;

  public attach(el: HTMLElement): () => void {
    this.targetElement = el;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const code = e.code;
      this.keys.add(code);

      if (code === 'Escape') {
        this.queued.pause = true;
        return;
      }
      if (!this.active) return;

      if (code === 'Space') {
        e.preventDefault();
        this.queued.jump = true;
      } else if (code === 'KeyE') {
        this.queued.interact = true;
      } else if (code === 'KeyX') {
        this.queued.drop = true;
      } else if (code === 'KeyF') {
        this.queued.bark = true;
      } else if (code === 'KeyV') {
        this.queued.play = true;
      } else if (code === 'KeyT') {
        this.queued.mark = true;
      } else if (code === 'KeyR') {
        this.queued.howl = true;
      } else if (code === 'KeyQ') {
        this.queued.sniff = true;
      } else if (code === 'KeyU') {
        this.queued.unfollow = true;
      } else if (code === 'KeyC') {
        this.sneakToggled = !this.sneakToggled;
      } else if (code === 'Tab' || code === 'KeyG') {
        e.preventDefault();
        this.queued.toggleWheel = true;
      } else if (code === 'Digit1') {
        this.queued.emote = 'beg';
      } else if (code === 'Digit2') {
        this.queued.emote = 'sleep';
      } else if (code === 'Digit3') {
        this.queued.emote = 'roll';
      } else if (code === 'Digit4') {
        this.queued.emote = 'scratch';
      } else if (code === 'Digit5') {
        this.queued.emote = 'shake';
      } else if (code === 'Digit6') {
        this.queued.emote = 'dig';
      } else if (code === 'Digit7') {
        this.queued.emote = 'sit';
      } else if (code === 'Digit8') {
        this.queued.emote = 'play';
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    const onBlur = () => {
      this.keys.clear();
      this.isDragging = false;
      this.hasHoverRef = false;
    };

    const onMouseDown = (e: MouseEvent) => {
      if (!this.active) return;
      if (e.button === 2) {
        this.queued.play = true;
      } else if (e.button === 0 && this.pointerLocked) {
        // Left-click barks immediately when camera look is locked!
        this.queued.bark = true;
      }

      if (e.button === 0 || e.button === 2) {
        this.isDragging = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        if (!this.pointerLocked && e.target === this.targetElement && this.targetElement?.requestPointerLock) {
          try {
            const p = this.targetElement.requestPointerLock() as unknown as Promise<void> | undefined;
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch {
            // Smooth hover/drag fallback active
          }
        }
      }
    };

    const onMouseUp = () => {
      this.isDragging = false;
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!this.active) {
        this.hasHoverRef = false;
        return;
      }
      if (this.pointerLocked) {
        // Ignore OS/browser pointer-lock activation spikes (>180px in one event)
        if (Math.abs(e.movementX) < 180 && Math.abs(e.movementY) < 180) {
          this.lookDeltaX += e.movementX;
          this.lookDeltaY += e.movementY;
        }
      } else if (this.isDragging || e.target === this.targetElement) {
        // Free mouse-look even without pointer lock when cursor moves across canvas!
        if (this.hasHoverRef) {
          const dx = e.clientX - this.lastPointerX;
          const dy = e.clientY - this.lastPointerY;
          if (Math.abs(dx) < 140 && Math.abs(dy) < 140) {
            const mul = this.isDragging ? 1.1 : 0.72;
            this.lookDeltaX += dx * mul;
            this.lookDeltaY += dy * mul;
          }
        }
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.hasHoverRef = true;
      } else {
        this.hasHoverRef = false;
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (!this.active) return;
      if (e.target === this.targetElement) {
        e.preventDefault();
        this.zoomDelta += e.deltaY;
      }
    };

    const onPointerLockChange = () => {
      this.pointerLocked = document.pointerLockElement === this.targetElement;
    };

    const onContextMenu = (e: MouseEvent) => {
      if (this.active && e.target === this.targetElement) e.preventDefault();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    el.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    el.addEventListener('wheel', onWheel, { passive: false });
    document.addEventListener('pointerlockchange', onPointerLockChange);
    el.addEventListener('contextmenu', onContextMenu);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      el.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      el.removeEventListener('wheel', onWheel);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      el.removeEventListener('contextmenu', onContextMenu);
    };
  }

  public setActive(active: boolean): void {
    this.active = active;
    this.hasHoverRef = false;
    if (!active) {
      this.keys.clear();
      this.isDragging = false;
      if (document.pointerLockElement) {
        try {
          document.exitPointerLock();
        } catch {
          // Ignore
        }
      }
    }
  }

  public setMobileMove(x: number, z: number, sprint: boolean): void {
    this.mobileMoveX = x;
    this.mobileMoveZ = z;
    this.mobileSprint = sprint;
  }

  public addMobileLook(dx: number, dy: number): void {
    this.lookDeltaX += dx;
    this.lookDeltaY += dy;
  }

  public triggerAction(
    action:
      | 'jump'
      | 'interact'
      | 'drop'
      | 'bark'
      | 'play'
      | 'mark'
      | 'howl'
      | 'sniff'
      | 'unfollow'
      | 'sneak'
      | 'pause'
  ): void {
    if (action === 'sneak') {
      this.sneakToggled = !this.sneakToggled;
    } else {
      this.queued[action] = true;
    }
  }

  public triggerEmote(emote: DogEmote): void {
    this.queued.emote = emote;
  }

  public consume(): InputSnapshot {
    let moveX = 0;
    let moveZ = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;

    if (Math.abs(this.mobileMoveX) > 0.05 || Math.abs(this.mobileMoveZ) > 0.05) {
      moveX = this.mobileMoveX;
      moveZ = this.mobileMoveZ;
    }

    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    const snap: InputSnapshot = {
      moveX,
      moveZ,
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.mobileSprint,
      sneak: this.sneakToggled,
      jumpPressed: this.queued.jump,
      interactPressed: this.queued.interact,
      dropPressed: this.queued.drop,
      barkPressed: this.queued.bark,
      playPressed: this.queued.play,
      markPressed: this.queued.mark,
      howlPressed: this.queued.howl,
      sniffPressed: this.queued.sniff,
      unfollowPressed: this.queued.unfollow,
      pausePressed: this.queued.pause,
      toggleWheelPressed: this.queued.toggleWheel,
      emotePressed: this.queued.emote,
      lookDeltaX: this.lookDeltaX,
      lookDeltaY: this.lookDeltaY,
      zoomDelta: this.zoomDelta,
    };

    this.queued.jump = false;
    this.queued.interact = false;
    this.queued.drop = false;
    this.queued.bark = false;
    this.queued.play = false;
    this.queued.mark = false;
    this.queued.howl = false;
    this.queued.sniff = false;
    this.queued.unfollow = false;
    this.queued.pause = false;
    this.queued.toggleWheel = false;
    this.queued.emote = null;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.zoomDelta = 0;

    return snap;
  }
}
