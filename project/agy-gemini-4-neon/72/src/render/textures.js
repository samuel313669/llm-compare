import * as THREE from 'three';

function makeCanvas(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  return { canvas, ctx, size };
}

function finalizeTexture(canvas, repeat = false) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(theme) {
  const linkAccent = `#${theme.linkTrim.toString(16).padStart(6, '0')}`;
  const linkBase = `#${theme.linkColor.toString(16).padStart(6, '0')}`;
  const platAccent = `#${theme.platformTrim.toString(16).padStart(6, '0')}`;
  const platBase = `#${theme.platformColor.toString(16).padStart(6, '0')}`;

  // 1. Standard Link Deck (brushed dark alloy + etched micro-traces + luminous perimeter rail)
  const linkTex = (() => {
    const { canvas, ctx, size } = makeCanvas(256);
    ctx.fillStyle = linkBase;
    ctx.fillRect(0, 0, size, size);

    // Subtle brushed grain
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let y = 0; y < size; y += 4) {
      ctx.fillRect(0, y, size, 1);
    }

    // Inner recessed bevel panel
    ctx.strokeStyle = 'rgba(0,0,0,0.48)';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, size - 20, size - 20);

    // Circuit bus traces
    ctx.strokeStyle = linkAccent;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 2;
    for (let i = 48; i <= size - 48; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 22);
      ctx.lineTo(i, size - 22);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(22, i);
      ctx.lineTo(size - 22, i);
      ctx.stroke();
    }

    // Precision corner brackets
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 3;
    const b = 26;
    const corners = [
      [18, 18, 1, 1],
      [size - 18, 18, -1, 1],
      [18, size - 18, 1, -1],
      [size - 18, size - 18, -1, -1],
    ];
    for (const [cx, cy, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * b, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + sy * b);
      ctx.stroke();
    }

    // Center conduit node
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = linkAccent;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    return finalizeTexture(canvas);
  })();

  // 2. Old Protocol Link Deck (copper-amber industrial plates + hazard striping + legacy pins)
  const oldLinkTex = (() => {
    const { canvas, ctx, size } = makeCanvas(256);
    ctx.fillStyle = '#2d1e10';
    ctx.fillRect(0, 0, size, size);

    // Diagonal amber hazard ribbing
    ctx.save();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.24)';
    ctx.lineWidth = 14;
    for (let d = -size; d < size * 2; d += 38) {
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d - size, size);
      ctx.stroke();
    }
    ctx.restore();

    // Heavy riveted border frame
    ctx.strokeStyle = '#f59e0b';
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, size - 24, size - 24);

    // Legacy bus pins
    ctx.fillStyle = '#fbbf24';
    ctx.globalAlpha = 0.6;
    for (let x = 44; x <= size - 44; x += 28) {
      ctx.fillRect(x - 4, 24, 8, 14);
      ctx.fillRect(x - 4, size - 38, 8, 14);
    }

    // Center legacy waveform glyph
    ctx.globalAlpha = 0.72;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(46, size / 2);
    ctx.lineTo(84, size / 2);
    ctx.lineTo(104, size / 2 - 28);
    ctx.lineTo(132, size / 2 + 28);
    ctx.lineTo(154, size / 2);
    ctx.lineTo(210, size / 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    return finalizeTexture(canvas);
  })();

  // 3. Elevated Equipment Platform Deck (titanium mounting socket + bolted octagon)
  const platformTex = (() => {
    const { canvas, ctx, size } = makeCanvas(256);
    ctx.fillStyle = platBase;
    ctx.fillRect(0, 0, size, size);

    // Subtle diamond grip pattern
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1.5;
    for (let x = 0; x <= size; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(size, size - x);
      ctx.moveTo(0, x);
      ctx.lineTo(size - x, size);
      ctx.stroke();
    }

    // Chamfered heavy outer rim
    ctx.strokeStyle = platAccent;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 5;
    ctx.strokeRect(10, 10, size - 20, size - 20);

    // Central octagonal hardware socket
    const cx = size / 2;
    const cy = size / 2;
    const r = 68;
    ctx.fillStyle = 'rgba(4, 12, 24, 0.55)';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = platAccent;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.9;
    ctx.stroke();

    // Inner crosshairs & mounting bolts
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    for (const [bx, by] of [[30, 30], [size - 30, 30], [30, size - 30], [size - 30, size - 30]]) {
      ctx.beginPath();
      ctx.arc(bx, by, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    return finalizeTexture(canvas);
  })();

  // 4. Switch Node Deck (L3 Optical Router Hub)
  const nodeTex = (() => {
    const { canvas, ctx, size } = makeCanvas(256);
    ctx.fillStyle = '#14152c';
    ctx.fillRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;
    // Cardinal port lanes
    ctx.fillStyle = 'rgba(168, 85, 247, 0.25)';
    ctx.fillRect(cx - 26, 0, 52, size);
    ctx.fillRect(0, cy - 26, size, 52);

    // Concentric router rings
    const rings = [98, 72, 44];
    rings.forEach((r, idx) => {
      ctx.strokeStyle = idx === 0 ? '#a855f7' : idx === 1 ? '#38bdf8' : '#f8fafc';
      ctx.globalAlpha = idx === 2 ? 0.9 : 0.72;
      ctx.lineWidth = idx === 0 ? 5 : 3;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Radial tick marks
    ctx.strokeStyle = '#c084fc';
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 2;
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 76, cy + Math.sin(a) * 76);
      ctx.lineTo(cx + Math.cos(a) * 92, cy + Math.sin(a) * 92);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    return finalizeTexture(canvas);
  })();

  // 5. Deep Protocol Abyss Grid Texture (tiling underneath battlefield)
  const protocolGridTex = (() => {
    const { canvas, ctx, size } = makeCanvas(512);
    ctx.clearRect(0, 0, size, size);

    // Major & minor protocol grid
    const pri = `#${theme.gridPrimary.toString(16).padStart(6, '0')}`;
    const sec = `#${theme.gridSecondary.toString(16).padStart(6, '0')}`;

    ctx.strokeStyle = pri;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1;
    for (let p = 0; p < size; p += 32) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    ctx.strokeStyle = sec;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2;
    for (let p = 0; p < size; p += 128) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    // Subtle protocol labels & data nodes
    ctx.fillStyle = sec;
    ctx.globalAlpha = 0.45;
    ctx.font = 'bold 14px monospace';
    const labels = ['L2::ETH', 'L3::BGP', 'TCP::SYN', 'TLS::1.3', 'IDS::OK', 'VLAN::08'];
    for (let i = 0; i < 6; i++) {
      const lx = (i % 3) * 164 + 14;
      const ly = Math.floor(i / 3) * 256 + 24;
      ctx.fillText(labels[i], lx, ly);
      ctx.beginPath();
      ctx.arc(lx - 6, ly - 5, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    const t = finalizeTexture(canvas, true);
    t.repeat.set(9, 9);
    return t;
  })();

  // 6. Soft Glow Sprite Texture
  const glowTex = (() => {
    const { canvas, ctx, size } = makeCanvas(128);
    const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.28, 'rgba(255,255,255,0.65)');
    g.addColorStop(0.65, 'rgba(255,255,255,0.16)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return finalizeTexture(canvas);
  })();

  // 7. Hex Shield Texture
  const hexShieldTex = (() => {
    const { canvas, ctx, size } = makeCanvas(256);
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.5;
    const r = 20;
    const dx = r * 1.5;
    const dy = r * Math.sqrt(3);
    for (let row = -1; row < size / dy + 2; row++) {
      for (let col = -1; col < size / dx + 2; col++) {
        const cx = col * dx;
        const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
    const t = finalizeTexture(canvas, true);
    t.repeat.set(2, 2);
    return t;
  })();

  // 8. Hazard Stripes Texture (Air-Gap & Server Racks)
  const hazardTex = (() => {
    const { canvas, ctx, size } = makeCanvas(128);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 18;
    for (let i = -size; i < size * 2; i += 38) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i - size, size);
      ctx.stroke();
    }
    return finalizeTexture(canvas, true);
  })();

  return {
    linkTex,
    oldLinkTex,
    platformTex,
    nodeTex,
    protocolGridTex,
    glowTex,
    hexShieldTex,
    hazardTex,
  };
}
