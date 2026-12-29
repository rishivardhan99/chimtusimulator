import React, { useEffect, useRef } from 'react';
import { MinimapBlip } from '../../types/game';

interface MinimapProps {
  playerPos: [number, number, number];
  cameraYaw: number;
  blips: MinimapBlip[];
  areaName: string;
  size?: number;
}

export const Minimap: React.FC<MinimapProps> = ({
  playerPos,
  cameraYaw,
  blips,
  areaName,
  size = 136,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const mapSize = canvas.width;
    const r = mapSize / 2;
    const scale = mapSize < 115 ? 1.5 : 2.0; // pixels per world meter

    ctx.clearRect(0, 0, mapSize, mapSize);
    ctx.save();
    ctx.beginPath();
    ctx.arc(r, r, r - 3, 0, Math.PI * 2);
    ctx.clip();

    // Dark warm asphalt/earth base
    ctx.fillStyle = '#2d241e';
    ctx.fillRect(0, 0, mapSize, mapSize);

    // Rotate & translate world around player facing camera yaw
    ctx.translate(r, r);
    ctx.rotate(cameraYaw);

    const px = playerPos[0];
    const pz = playerPos[2];

    const toLocal = (wx: number, wz: number): [number, number] => [
      (wx - px) * scale,
      (wz - pz) * scale,
    ];

    // Gully Park grass
    const [gkx, gkz] = toLocal(-55, -51);
    ctx.fillStyle = '#3f6e33';
    ctx.fillRect(gkx, gkz, 46 * scale, 42 * scale);

    // Shanti Colony block
    const [scx, scz] = toLocal(-38, 12);
    ctx.fillStyle = '#5c493a';
    ctx.fillRect(scx, scz, 26 * scale, 28 * scale);

    // Sabzi Mandi block
    const [smx, smz] = toLocal(11, 11);
    ctx.fillStyle = '#4e5d3a';
    ctx.fillRect(smx, smz, 24 * scale, 20 * scale);

    // Chicken Centre & Chai Bandi footprints
    const [ccx, ccz] = toLocal(12, -18);
    ctx.fillStyle = '#8e2424';
    ctx.fillRect(ccx, ccz, 9 * scale, 6 * scale);
    const [cbx, cbz] = toLocal(-13, -17);
    ctx.fillStyle = '#c47b14';
    ctx.fillRect(cbx, cbz, 7 * scale, 5 * scale);

    // Main MG Bazaar Roads
    const [ewx, ewz] = toLocal(-70, -6);
    ctx.fillStyle = '#545963';
    ctx.fillRect(ewx, ewz, 140 * scale, 12 * scale);
    const [nsx, nsz] = toLocal(-5.2, -62);
    ctx.fillRect(nsx, nsz, 10.5 * scale, 124 * scale);

    // World blips
    for (const b of blips) {
      const [bx, bz] = toLocal(b.x, b.z);
      const dist = Math.hypot(bx, bz);
      const maxR = r - 10;
      const drawX = dist > maxR ? (bx / dist) * maxR : bx;
      const drawY = dist > maxR ? (bz / dist) * maxR : bz;

      ctx.beginPath();
      if (b.kind === 'mission') {
        ctx.fillStyle = '#ffc82c';
        ctx.strokeStyle = '#231712';
        ctx.lineWidth = 2;
        ctx.arc(drawX, drawY, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (b.kind === 'chaser') {
        ctx.fillStyle = '#ff3d3d';
        ctx.arc(drawX, drawY, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'friend') {
        ctx.fillStyle = '#00e676';
        ctx.arc(drawX, drawY, 4.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'dog') {
        ctx.fillStyle = '#f5a623';
        ctx.arc(drawX, drawY, 3.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'activity') {
        ctx.fillStyle = '#29b6f6';
        ctx.arc(drawX, drawY, 5.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'trash' && dist < maxR) {
        ctx.fillStyle = '#9ccc65';
        ctx.fillRect(drawX - 2, drawY - 2, 4, 4);
      } else if (b.kind === 'food' && dist < maxR) {
        ctx.fillStyle = '#ffb300';
        ctx.arc(drawX, drawY, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();

    // Player center arrow
    ctx.save();
    ctx.translate(r, r);
    ctx.fillStyle = '#fff6e3';
    ctx.strokeStyle = '#231712';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5.5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5.5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Outer brass bezel
    ctx.strokeStyle = '#ffc82c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(r, r, r - 2, 0, Math.PI * 2);
    ctx.stroke();
  }, [playerPos, cameraYaw, blips, size]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
      <canvas
        ref={canvasRef}
        width={size}
        height={size}
        style={{
          borderRadius: '50%',
          boxShadow: '0 8px 22px rgba(0,0,0,0.48)',
          background: '#231712',
        }}
      />
      <div
        style={{
          background: 'rgba(35, 23, 18, 0.85)',
          color: '#fff6e3',
          padding: size < 115 ? '2px 7px' : '3px 10px',
          borderRadius: 999,
          fontSize: size < 115 ? 9.5 : 11,
          fontWeight: 800,
          border: '1.5px solid #ffc82c',
          whiteSpace: 'nowrap',
          maxWidth: size < 115 ? 128 : undefined,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {areaName}
      </div>
    </div>
  );
};
