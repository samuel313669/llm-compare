/**
 * Procedural Canvas2D -> WebGL textures for crisp architectural & cybernetic materials.
 * Zero external image dependencies.
 */

function makeTex(gl, size, drawFn, repeat = false) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  drawFn(ctx, size);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  return tex;
}

export function createProceduralTextures(gl) {
  // White 1x1 fallback
  const white = makeTex(gl, 4, (ctx, s) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, s, s);
  });

  // Standard Link tile (sleek brushed slate w/ inlaid circuit traces)
  const link = makeTex(gl, 256, (ctx, s) => {
    ctx.fillStyle = '#1b3044';
    ctx.fillRect(0, 0, s, s);
    // Subtle brushed metal lines
    for (let y = 0; y < s; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.03)';
      ctx.fillRect(0, y, s, 1.5);
    }
    // Inner bevel frame
    ctx.strokeStyle = 'rgba(72, 165, 224, 0.36)';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, s - 20, s - 20);
    // Data bus tracks
    ctx.strokeStyle = 'rgba(62, 198, 225, 0.28)';
    ctx.lineWidth = 4;
    for (const off of [84, 128, 172]) {
      ctx.beginPath(); ctx.moveTo(0, off); ctx.lineTo(s, off); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(off, 0); ctx.lineTo(off, s); ctx.stroke();
    }
    // Corner solder pads
    ctx.fillStyle = '#3dc0dd';
    for (const [x, y] of [[24, 24], [s - 24, 24], [24, s - 24], [s - 24, s - 24]]) {
      ctx.fillRect(x - 6, y - 6, 12, 12);
    }
    // Center subtle crosshair
    ctx.fillStyle = 'rgba(84, 210, 240, 0.16)';
    ctx.beginPath(); ctx.arc(s / 2, s / 2, 18, 0, Math.PI * 2); ctx.fill();
  });

  // Legacy Protocol Link (warm amber-brown corroded ribbed bus + caution rim)
  const legacy = makeTex(gl, 256, (ctx, s) => {
    ctx.fillStyle = '#3c2c1a';
    ctx.fillRect(0, 0, s, s);
    // Diagonal warning stripes along outer band
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, s, s);
    ctx.rect(24, 24, s - 48, s - 48);
    ctx.clip('evenodd');
    ctx.fillStyle = '#c88c34';
    for (let i = -s; i < s * 2; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 16, 0);
      ctx.lineTo(i + 16 - s, s);
      ctx.lineTo(i - s, s);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // Ribbed legacy copper bus grating inside
    for (let y = 30; y < s - 30; y += 22) {
      ctx.fillStyle = '#604523';
      ctx.fillRect(28, y, s - 56, 10);
      ctx.fillStyle = '#c8923e';
      ctx.fillRect(28, y + 10, s - 56, 4);
    }
    // Inner amber rivet dots
    ctx.fillStyle = '#efb34a';
    for (const [x, y] of [[38, 38], [s - 38, 38], [38, s - 38], [s - 38, s - 38]]) {
      ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
    }
  });

  // Platform deck (anodized steel hex-grip plate w/ corner anchor sockets)
  const platform = makeTex(gl, 256, (ctx, s) => {
    ctx.fillStyle = '#2c4154';
    ctx.fillRect(0, 0, s, s);
    // Subtle bevel grid
    ctx.fillStyle = '#364f66';
    ctx.fillRect(14, 14, s - 28, s - 28);
    ctx.strokeStyle = 'rgba(130, 210, 232, 0.32)';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, s - 36, s - 36);
    // Cross-bracing grip texture
    ctx.strokeStyle = 'rgba(20, 32, 44, 0.38)';
    ctx.lineWidth = 5;
    for (let x = 44; x < s - 40; x += 28) {
      for (let y = 44; y < s - 40; y += 28) {
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Mounting pad ring
    ctx.strokeStyle = 'rgba(72, 218, 206, 0.45)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, 62, 0, Math.PI * 2);
    ctx.stroke();
    // Anchor bolts
    ctx.fillStyle = '#8ad6e4';
    for (const [x, y] of [[32, 32], [s - 32, 32], [32, s - 32], [s - 32, s - 32]]) {
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
    }
  });

  // Switch Node chassis top
  const node = makeTex(gl, 256, (ctx, s) => {
    ctx.fillStyle = '#24313f';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#efb34a';
    ctx.lineWidth = 8;
    ctx.strokeRect(12, 12, s - 24, s - 24);
    // Octagonal router ring
    ctx.save();
    ctx.translate(s / 2, s / 2);
    ctx.strokeStyle = '#5ee0f0';
    ctx.lineWidth = 6;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = Math.cos(a) * 86;
      const py = Math.sin(a) * 86;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    // 4-way switch arrows
    ctx.fillStyle = '#efb34a';
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -68); ctx.lineTo(18, -42); ctx.lineTo(-18, -42);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  });

  // Server rack louver (Map 1 obstacle)
  const rack = makeTex(gl, 256, (ctx, s) => {
    ctx.fillStyle = '#18222e';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#2b3e52';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, s - 16, s - 16);
    for (let y = 26; y < s - 20; y += 22) {
      ctx.fillStyle = '#0e1620';
      ctx.fillRect(24, y, s - 48, 12);
      ctx.fillStyle = (y % 44 === 0) ? '#2ad2c5' : '#409eff';
      ctx.fillRect(32, y + 3, 18, 6);
      ctx.fillStyle = '#334d66';
      ctx.fillRect(62, y + 3, 130, 6);
    }
  });

  // Public fiber stream (Map 2 river)
  const river = makeTex(gl, 256, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, s, 0);
    g.addColorStop(0, '#0a1f4a');
    g.addColorStop(0.5, '#12407c');
    g.addColorStop(1, '#0a1f4a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(72, 188, 255, 0.55)';
    ctx.lineWidth = 4;
    for (let y = 16; y < s; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(s * 0.3, y - 10, s * 0.7, y + 10, s, y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(240, 178, 62, 0.55)';
    for (let i = 0; i < 14; i++) {
      ctx.fillRect((i * 47) % s, (i * 59) % s, 26, 4);
    }
  }, true);

  // Air-gap hazard steel (Map 3 obstacle)
  const airgap = makeTex(gl, 256, (ctx, s) => {
    ctx.fillStyle = '#1f2324';
    ctx.fillRect(0, 0, s, s);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, s, 26);
    ctx.rect(0, s - 26, s, 26);
    ctx.clip();
    ctx.fillStyle = '#d49a2a';
    for (let i = -s; i < s * 2; i += 34) {
      ctx.beginPath();
      ctx.moveTo(i, 0); ctx.lineTo(i + 18, 0); ctx.lineTo(i + 18 - 40, s); ctx.lineTo(i - 40, s);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = '#3c4544';
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 34, s - 40, s - 68);
    ctx.fillStyle = '#161b1c';
    ctx.fillRect(36, 48, s - 72, s - 96);
    // Turbine grille
    ctx.strokeStyle = 'rgba(66, 200, 185, 0.25)';
    ctx.lineWidth = 6;
    for (let y = 64; y < s - 56; y += 22) {
      ctx.beginPath(); ctx.moveTo(44, y); ctx.lineTo(s - 44, y); ctx.stroke();
    }
  });

  // Soft grid slab texture for deep protocol layer
  const protoGrid = makeTex(gl, 256, (ctx, s) => {
    ctx.fillStyle = '#07111c';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(56, 178, 214, 0.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(56, 178, 214, 0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(s / 2, 0); ctx.lineTo(s / 2, s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, s / 2); ctx.lineTo(s, s / 2); ctx.stroke();
    ctx.fillStyle = 'rgba(82, 224, 240, 0.45)';
    ctx.fillRect(s / 2 - 4, s / 2 - 4, 8, 8);
  }, true);

  return { white, link, legacy, platform, node, rack, river, airgap, protoGrid };
}
