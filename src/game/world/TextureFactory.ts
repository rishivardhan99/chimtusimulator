import * as THREE from 'three';

function createCanvasTex(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class TextureFactory {
  public static createGroundTexture(): THREE.CanvasTexture {
    return createCanvasTex(
      256,
      (ctx, s) => {
        ctx.fillStyle = '#c9ae84';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 1600; i++) {
          const x = Math.random() * s;
          const y = Math.random() * s;
          const r = 1 + Math.random() * 3.5;
          ctx.fillStyle =
            Math.random() < 0.5 ? 'rgba(138, 108, 72, 0.14)' : 'rgba(244, 228, 198, 0.14)';
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        // Subtle paver/stone seams
        ctx.strokeStyle = 'rgba(110, 86, 58, 0.1)';
        ctx.lineWidth = 1;
        for (let y = 0; y < s; y += 32) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(s, y);
          ctx.stroke();
        }
      },
      26,
      26
    );
  }

  public static createAsphaltTexture(): THREE.CanvasTexture {
    return createCanvasTex(
      256,
      (ctx, s) => {
        ctx.fillStyle = '#31343a';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 2400; i++) {
          const x = Math.random() * s;
          const y = Math.random() * s;
          ctx.fillStyle =
            Math.random() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(15,15,20,0.16)';
          ctx.fillRect(x, y, 2, 2);
        }
      },
      18,
      2
    );
  }

  public static createSidewalkTexture(): THREE.CanvasTexture {
    return createCanvasTex(
      256,
      (ctx, s) => {
        ctx.fillStyle = '#bdb2a2';
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = 'rgba(82, 72, 62, 0.25)';
        ctx.lineWidth = 2;
        for (let y = 0; y < s; y += 32) {
          for (let x = 0; x < s; x += 32) {
            ctx.fillStyle = (x + y) % 64 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)';
            ctx.fillRect(x, y, 32, 32);
            ctx.strokeRect(x, y, 32, 32);
          }
        }
      },
      24,
      1.5
    );
  }

  public static createGrassTexture(): THREE.CanvasTexture {
    return createCanvasTex(
      256,
      (ctx, s) => {
        ctx.fillStyle = '#5c943e';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 1800; i++) {
          const x = Math.random() * s;
          const y = Math.random() * s;
          ctx.fillStyle =
            Math.random() < 0.5 ? 'rgba(130, 185, 78, 0.25)' : 'rgba(55, 98, 35, 0.22)';
          ctx.fillRect(x, y, 3, 5);
        }
      },
      10,
      10
    );
  }

  public static createPlasterTexture(baseHex: string): THREE.CanvasTexture {
    return createCanvasTex(
      128,
      (ctx, s) => {
        ctx.fillStyle = baseHex;
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 500; i++) {
          ctx.fillStyle =
            Math.random() < 0.5 ? 'rgba(0,0,0,0.045)' : 'rgba(255,255,255,0.045)';
          ctx.fillRect(Math.random() * s, Math.random() * s, 4, 3);
        }
      },
      2,
      2
    );
  }

  public static createContactShadowTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
      grad.addColorStop(0, 'rgba(20, 12, 8, 0.52)');
      grad.addColorStop(0.6, 'rgba(20, 12, 8, 0.22)');
      grad.addColorStop(1, 'rgba(20, 12, 8, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    }
    return new THREE.CanvasTexture(c);
  }
}
