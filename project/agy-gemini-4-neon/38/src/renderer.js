(function (global) {
  'use strict';

  const Suika = (global.Suika = global.Suika || {});

  /**
   * Hand-drawn Canvas 2D renderer for all 11 cute fruits, expressions,
   * offscreen body sprite caching, and icon rendering for UI/evolution chart.
   */
  const spriteCache = new Map();

  function getDevicePixelRatio() {
    return Math.min(Math.max(global.devicePixelRatio || 1, 1), 2);
  }

  /**
   * Draws a single organic teardrop leaf centered at origin, pointing along angle.
   */
  function drawLeaf(ctx, x, y, len, width, angle, fillLight, fillDark, stroke) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const grad = ctx.createLinearGradient(0, 0, len, 0);
    grad.addColorStop(0, fillLight);
    grad.addColorStop(1, fillDark);

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.48, -width, len, 0);
    ctx.quadraticCurveTo(len * 0.48, width, 0, 0);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = Math.max(1.1, len * 0.09);
    ctx.strokeStyle = stroke;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Leaf midrib vein
    ctx.beginPath();
    ctx.moveTo(len * 0.14, 0);
    ctx.lineTo(len * 0.78, 0);
    ctx.lineWidth = Math.max(0.8, len * 0.055);
    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Draws glossy hand-drawn crescent highlight + subtle rim bounce light.
   */
  function drawGlossAndRim(ctx, r, intensity) {
    const alpha = intensity == null ? 0.42 : intensity;
    ctx.save();
    // Main upper-left crescent highlight
    ctx.translate(-r * 0.34, -r * 0.36);
    ctx.rotate(-0.62);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.24, r * 0.12, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.fill();

    // Small sparkling companion dot
    ctx.beginPath();
    ctx.arc(r * 0.3, r * 0.04, Math.max(1.5, r * 0.055), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.75, alpha + 0.15)})`;
    ctx.fill();
    ctx.restore();

    // Soft warm bounce light along lower-right rim
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.87, 0.35, 1.35);
    ctx.strokeStyle = 'rgba(255, 255, 240, 0.22)';
    ctx.lineWidth = Math.max(1.5, r * 0.07);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Draws the bespoke body + botanical textures + stem/leaves for a fruit level (0..10)
   * centered at (0, 0) with radius `r`.
   */
  function drawFruitBody(ctx, level, r) {
    const def = Suika.FRUITS[level];
    const strokeW = Math.max(1.8, Math.min(3.8, r * 0.055));

    ctx.save();

    if (level === 0) {
      // 1. 葡萄 (Grape) - velvety purple berry with plump cluster shading & curled tendril
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.32, r * 0.1, 0, 0, r);
      grad.addColorStop(0, '#cf9eff');
      grad.addColorStop(0.55, '#8b4bc9');
      grad.addColorStop(1, '#501e82');

      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Subtle grape bloom rings
      ctx.fillStyle = 'rgba(225, 190, 255, 0.14)';
      ctx.beginPath();
      ctx.arc(-r * 0.28, r * 0.25, r * 0.32, 0, Math.PI * 2);
      ctx.arc(r * 0.32, -r * 0.18, r * 0.28, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineWidth = strokeW;
      ctx.strokeStyle = def.outlineColor;
      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.stroke();

      drawGlossAndRim(ctx, r, 0.48);

      // Tiny stem & curly grape tendril
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.85);
      ctx.quadraticCurveTo(r * 0.12, -r * 1.12, r * 0.3, -r * 1.06);
      ctx.strokeStyle = '#5c3b20';
      ctx.lineWidth = Math.max(1.8, r * 0.12);
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(-r * 0.14, -r * 1.05, r * 0.14, 0.2, Math.PI * 1.6);
      ctx.strokeStyle = '#5aa33c';
      ctx.lineWidth = Math.max(1.2, r * 0.08);
      ctx.stroke();
    } else if (level === 1) {
      // 2. 樱桃 (Cherry) - glossy ruby red with cute top dimple, curved stem & green leaf
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.08, 0, r * 0.05, r);
      grad.addColorStop(0, '#ff8d9e');
      grad.addColorStop(0.45, '#e8334d');
      grad.addColorStop(1, '#961125');

      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = strokeW;
      ctx.strokeStyle = def.outlineColor;
      ctx.stroke();

      // Top cherry dimple
      ctx.beginPath();
      ctx.arc(0, -r * 0.72, r * 0.22, 0.35, Math.PI - 0.35);
      ctx.strokeStyle = 'rgba(115, 10, 26, 0.45)';
      ctx.lineWidth = Math.max(1.4, r * 0.075);
      ctx.lineCap = 'round';
      ctx.stroke();

      drawGlossAndRim(ctx, r, 0.54);

      // Curved stem + leaf
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.74);
      ctx.quadraticCurveTo(r * 0.08, -r * 1.15, r * 0.28, -r * 1.18);
      ctx.strokeStyle = '#6b4226';
      ctx.lineWidth = Math.max(1.8, r * 0.1);
      ctx.lineCap = 'round';
      ctx.stroke();

      drawLeaf(ctx, r * 0.05, -r * 0.96, r * 0.52, r * 0.2, -0.55, '#8ee053', '#499e26', '#2e6916');
    } else if (level === 2) {
      // 3. 橘子 (Orange) - sunny citrus with peel pores, green calyx star & leaf
      const grad = ctx.createRadialGradient(-r * 0.28, -r * 0.34, r * 0.1, 0, 0, r);
      grad.addColorStop(0, '#ffd07d');
      grad.addColorStop(0.5, '#ff8b1f');
      grad.addColorStop(1, '#c95400');

      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Subtle tangerine dimple pores
      ctx.fillStyle = 'rgba(179, 68, 0, 0.22)';
      const pores = [
        [-0.55, -0.1], [-0.42, 0.38], [0.52, -0.22], [0.46, 0.32],
        [0.18, 0.62], [-0.22, 0.66], [0.64, 0.08], [-0.62, -0.35],
      ];
      for (let i = 0; i < pores.length; i++) {
        ctx.beginPath();
        ctx.arc(pores[i][0] * r, pores[i][1] * r, Math.max(1.1, r * 0.042), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.lineWidth = strokeW;
      ctx.strokeStyle = def.outlineColor;
      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.stroke();

      drawGlossAndRim(ctx, r, 0.44);

      // Green star calyx on crown
      ctx.save();
      ctx.translate(0, -r * 0.8);
      ctx.fillStyle = '#4fa62d';
      ctx.strokeStyle = '#286314';
      ctx.lineWidth = Math.max(1.2, r * 0.045);
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a1 = (i * Math.PI * 2) / 5 - Math.PI / 2;
        const a2 = a1 + Math.PI / 5;
        const ox = Math.cos(a1) * r * 0.22;
        const oy = Math.sin(a1) * r * 0.13;
        const ix = Math.cos(a2) * r * 0.09;
        const iy = Math.sin(a2) * r * 0.06;
        if (i === 0) ctx.moveTo(ox, oy);
        else ctx.lineTo(ox, oy);
        ctx.lineTo(ix, iy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      drawLeaf(ctx, r * 0.04, -r * 0.88, r * 0.46, r * 0.17, -0.45, '#8ee053', '#499e26', '#286314');
    } else if (level === 3) {
      // 4. 柠檬 (Lemon) - bright zesty yellow with citrus texture, lemon-nub accent & leaf
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.32, r * 0.1, 0, 0, r);
      grad.addColorStop(0, '#fff9b3');
      grad.addColorStop(0.55, '#fae034');
      grad.addColorStop(1, '#c99f08');

      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Subtle inner lemon segment aura
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = Math.max(1.2, r * 0.04);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Citrus dots
      ctx.fillStyle = 'rgba(176, 132, 0, 0.2)';
      const dots = [
        [-0.58, 0.08], [0.58, -0.05], [-0.46, 0.44], [0.46, 0.42],
        [0.05, 0.72], [-0.34, -0.52], [0.4, -0.46],
      ];
      for (let i = 0; i < dots.length; i++) {
        ctx.beginPath();
        ctx.arc(dots[i][0] * r, dots[i][1] * r, Math.max(1.1, r * 0.036), 0, Math.PI * 2);
        ctx.fill();
      }

      // Cute lemon top & bottom micro-nubs (subtle within silhouette)
      ctx.fillStyle = '#e5be17';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.92, r * 0.18, r * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineWidth = strokeW;
      ctx.strokeStyle = def.outlineColor;
      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.stroke();

      drawGlossAndRim(ctx, r, 0.48);

      // Stem + twin fresh leaves
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.9);
      ctx.lineTo(-r * 0.04, -r * 1.08);
      ctx.strokeStyle = '#61431b';
      ctx.lineWidth = Math.max(1.8, r * 0.08);
      ctx.lineCap = 'round';
      ctx.stroke();
      drawLeaf(ctx, 0, -r * 0.96, r * 0.44, r * 0.16, -0.4, '#8de04f', '#439621', '#286112');
    } else if (level === 4) {
      // 5. 猕猴桃 (Kiwi) - fuzzy warm-brown rim, lush emerald flesh, creamy core & black seed ring!
      // Outer fuzzy kiwi skin ring
      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = '#a67b4d';
      ctx.fill();

      // Tiny fuzzy skin ticks around border
      ctx.save();
      ctx.strokeStyle = '#734f2b';
      ctx.lineWidth = Math.max(1, r * 0.03);
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.87, Math.sin(a) * r * 0.87);
        ctx.lineTo(Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96);
        ctx.stroke();
      }
      ctx.restore();

      // Vibrant emerald kiwi flesh
      const fleshGrad = ctx.createRadialGradient(-r * 0.15, -r * 0.2, r * 0.12, 0, 0, r * 0.86);
      fleshGrad.addColorStop(0, '#c8f576');
      fleshGrad.addColorStop(0.55, '#82cc3b');
      fleshGrad.addColorStop(1, '#559421');

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
      ctx.fillStyle = fleshGrad;
      ctx.fill();

      // Pale creamy starburst center core
      const coreGrad = ctx.createRadialGradient(0, 0, r * 0.04, 0, 0, r * 0.36);
      coreGrad.addColorStop(0, '#f5ffcf');
      coreGrad.addColorStop(0.65, '#ddf79e');
      coreGrad.addColorStop(1, 'rgba(180, 235, 100, 0)');
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2);
      ctx.fillStyle = coreGrad;
      ctx.fill();

      // Delicate radiating white kiwi fibers
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 255, 210, 0.42)';
      ctx.lineWidth = Math.max(1.1, r * 0.032);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.24, Math.sin(a) * r * 0.24);
        ctx.lineTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72);
        ctx.stroke();
      }
      ctx.restore();

      // Iconic ring of cute black kiwi seeds (arranged nicely around face!)
      ctx.fillStyle = '#231912';
      const seedCount = 14;
      for (let i = 0; i < seedCount; i++) {
        const a = (i / seedCount) * Math.PI * 2 + 0.12;
        const dist = r * (i % 2 === 0 ? 0.56 : 0.64);
        ctx.save();
        ctx.translate(Math.cos(a) * dist, Math.sin(a) * dist);
        ctx.rotate(a);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.052, r * 0.028, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.lineWidth = strokeW;
      ctx.strokeStyle = def.outlineColor;
      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.stroke();

      drawGlossAndRim(ctx, r, 0.32);
    } else if (level === 5) {
      // 6. 番茄 (Tomato) - juicy glossy scarlet red with plump shading & 5-point green star calyx
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.34, r * 0.08, 0, r * 0.05, r);
      grad.addColorStop(0, '#ff9882');
      grad.addColorStop(0.42, '#ff4536');
      grad.addColorStop(1, '#b5180e');

      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Subtle plump tomato lobe contour lines
      ctx.strokeStyle = 'rgba(165, 16, 8, 0.16)';
      ctx.lineWidth = Math.max(1.5, r * 0.035);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.85, -1.9, -1.25);
      ctx.stroke();

      ctx.lineWidth = strokeW;
      ctx.strokeStyle = def.outlineColor;
      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.stroke();

      drawGlossAndRim(ctx, r, 0.52);

      // Lush 5-point bright green tomato sepal star at top
      ctx.save();
      ctx.translate(0, -r * 0.82);
      ctx.fillStyle = '#47a832';
      ctx.strokeStyle = '#1f5e14';
      ctx.lineWidth = Math.max(1.4, r * 0.036);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      const spikes = 5;
      for (let i = 0; i < spikes; i++) {
        const aOuter = (i * Math.PI * 2) / spikes - Math.PI / 2;
        const aInner = aOuter + Math.PI / spikes;
        const ox = Math.cos(aOuter) * r * 0.34;
        const oy = Math.sin(aOuter) * r * 0.18;
        const ix = Math.cos(aInner) * r * 0.11;
        const iy = Math.sin(aInner) * r * 0.07;
        if (i === 0) ctx.moveTo(ox, oy);
        else ctx.lineTo(ox, oy);
        ctx.lineTo(ix, iy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Short stubby green stem
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(r * 0.04, -r * 0.2, r * 0.12, -r * 0.26);
      ctx.strokeStyle = '#2d751f';
      ctx.lineWidth = Math.max(2.2, r * 0.075);
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    } else if (level === 6) {
      // 7. 桃子 (Peach) - creamy rose-pink gradient, delicate peach cleft groove & fresh twin leaves
      const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.28, r * 0.12, 0, r * 0.12, r * 1.05);
      grad.addColorStop(0, '#fff0e3');
      grad.addColorStop(0.38, '#ffb3c1');
      grad.addColorStop(0.78, '#ff7d9b');
      grad.addColorStop(1, '#d94c70');

      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Soft warm golden-cream bottom-left fuzz tint
      const fuzzGrad = ctx.createRadialGradient(-r * 0.32, r * 0.38, r * 0.05, -r * 0.25, r * 0.35, r * 0.58);
      fuzzGrad.addColorStop(0, 'rgba(255, 244, 214, 0.42)');
      fuzzGrad.addColorStop(1, 'rgba(255, 244, 214, 0)');
      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.5, 0, Math.PI * 2);
      ctx.fillStyle = fuzzGrad;
      ctx.fill();

      // Signature subtle peach cleft curve descending from top
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.94);
      ctx.quadraticCurveTo(r * 0.16, -r * 0.55, r * 0.04, -r * 0.36);
      ctx.strokeStyle = 'rgba(186, 56, 88, 0.32)';
      ctx.lineWidth = Math.max(1.8, r * 0.038);
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.lineWidth = strokeW;
      ctx.strokeStyle = def.outlineColor;
      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.stroke();

      drawGlossAndRim(ctx, r, 0.42);

      // Cute twin leaves at peach crown
      drawLeaf(ctx, -r * 0.02, -r * 0.92, r * 0.44, r * 0.16, -2.55, '#9ce85d', '#4da32a', '#2c6916');
      drawLeaf(ctx, r * 0.02, -r * 0.92, r * 0.48, r * 0.17, -0.48, '#9ce85d', '#4da32a', '#2c6916');
    } else if (level === 7) {
      // 8. 菠萝 (Pineapple) - golden honey body with diagonal diamond lattice & jaunty spiky green crown!
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.clip();

      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
      grad.addColorStop(0, '#fff099');
      grad.addColorStop(0.5, '#f7ba25');
      grad.addColorStop(1, '#ba7306');
      ctx.fillStyle = grad;
      ctx.fillRect(-r, -r, r * 2, r * 2);

      // Diagonal criss-cross pineapple diamond lattice
      const step = r * 0.36;
      ctx.strokeStyle = 'rgba(148, 86, 6, 0.32)';
      ctx.lineWidth = Math.max(1.4, r * 0.028);
      for (let k = -r * 2; k <= r * 2; k += step) {
        ctx.beginPath();
        ctx.moveTo(k - r, -r);
        ctx.lineTo(k + r, r);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(k + r, -r);
        ctx.lineTo(k - r, r);
        ctx.stroke();
      }

      // Little warm pineapple diamond center "eyes" (skipping center face area)
      ctx.fillStyle = 'rgba(138, 76, 4, 0.25)';
      for (let gx = -3; gx <= 3; gx++) {
        for (let gy = -3; gy <= 3; gy++) {
          const px = gx * step * 0.5;
          const py = gy * step * 0.5;
          if ((gx + gy) % 2 !== 0) continue;
          const d = Math.hypot(px, py);
          if (d > r * 0.42 && d < r * 0.88) {
            ctx.beginPath();
            ctx.arc(px, py, r * 0.032, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();

      // Main circle outline
      ctx.lineWidth = strokeW;
      ctx.strokeStyle = def.outlineColor;
      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.stroke();

      drawGlossAndRim(ctx, r, 0.36);

      // Spiky emerald pineapple crown tucked crisply on top
      ctx.save();
      ctx.translate(0, -r * 0.84);
      const crownLeaves = [
        { x: -r * 0.22, a: -2.25, len: r * 0.36, w: r * 0.1 },
        { x: r * 0.22, a: -0.89, len: r * 0.36, w: r * 0.1 },
        { x: -r * 0.11, a: -1.9, len: r * 0.42, w: r * 0.11 },
        { x: r * 0.11, a: -1.24, len: r * 0.42, w: r * 0.11 },
        { x: 0, a: -Math.PI / 2, len: r * 0.46, w: r * 0.12 },
      ];
      for (let i = 0; i < crownLeaves.length; i++) {
        const lf = crownLeaves[i];
        drawLeaf(ctx, lf.x, 0, lf.len, lf.w, lf.a, '#76db48', '#2f8a22', '#1b5712');
      }
      ctx.restore();
    } else if (level === 8) {
      // 9. 椰子 (Coconut) - warm fibrous chocolate shell with creamy tropical white inner cut!
      const shellGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r);
      shellGrad.addColorStop(0, '#b57c4e');
      shellGrad.addColorStop(0.55, '#85522d');
      shellGrad.addColorStop(1, '#522e15');

      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = shellGrad;
      ctx.fill();

      // Coconut fibrous husk brush strokes along shell ring
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = 'rgba(66, 34, 12, 0.35)';
      ctx.lineWidth = Math.max(1.3, r * 0.025);
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const r1 = r * 0.78;
        const r2 = r * 0.96;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.lineTo(Math.cos(a + 0.14) * r2, Math.sin(a + 0.14) * r2);
        ctx.stroke();
      }
      ctx.restore();

      // Creamy white inner coconut meat circle (classic brown-white tropical coconut visual!)
      const whiteGrad = ctx.createRadialGradient(-r * 0.18, -r * 0.22, r * 0.08, 0, 0, r * 0.76);
      whiteGrad.addColorStop(0, '#ffffff');
      whiteGrad.addColorStop(0.7, '#fcf5e6');
      whiteGrad.addColorStop(1, '#e8dcc3');

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.75, 0, Math.PI * 2);
      ctx.fillStyle = whiteGrad;
      ctx.fill();
      ctx.lineWidth = Math.max(1.6, r * 0.028);
      ctx.strokeStyle = '#6e4021';
      ctx.stroke();

      // Subtle inner coconut water shimmer
      const waterGrad = ctx.createRadialGradient(0, r * 0.06, r * 0.05, 0, r * 0.06, r * 0.48);
      waterGrad.addColorStop(0, 'rgba(218, 240, 245, 0.38)');
      waterGrad.addColorStop(1, 'rgba(218, 240, 245, 0)');
      ctx.beginPath();
      ctx.arc(0, r * 0.06, r * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = waterGrad;
      ctx.fill();

      // Outer brown shell ink border
      ctx.lineWidth = strokeW;
      ctx.strokeStyle = def.outlineColor;
      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.stroke();

      drawGlossAndRim(ctx, r, 0.3);
    } else if (level === 9) {
      // 10. 半个西瓜 (Half Watermelon) - striped green outer rind, crisp white pith, juicy ruby flesh & black seeds!
      // Outer dark-green rind ring
      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = '#2f9148';
      ctx.fill();

      // Subtle dark stripes along outer rind edge
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = '#155427';
      ctx.lineWidth = r * 0.09;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82);
        ctx.lineTo(Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02);
        ctx.stroke();
      }
      ctx.restore();

      // Crisp pale-white inner pith ring
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
      ctx.fillStyle = '#eefae6';
      ctx.fill();

      // Juicy vibrant ruby-red watermelon flesh
      const fleshGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.22, r * 0.08, 0, 0, r * 0.81);
      fleshGrad.addColorStop(0, '#ff8794');
      fleshGrad.addColorStop(0.45, '#f74358');
      fleshGrad.addColorStop(1, '#c41d34');

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
      ctx.fillStyle = fleshGrad;
      ctx.fill();

      // Decorative diagonal watermelon sheen line (subtle half-cut shine)
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.25, -r * 0.32, r * 0.55, r * 0.22, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Glossy teardrop black watermelon seeds arranged cleanly in outer ring around face
      const seedCount = 10;
      for (let i = 0; i < seedCount; i++) {
        const a = (i / seedCount) * Math.PI * 2 + 0.18;
        const dist = r * 0.57;
        ctx.save();
        ctx.translate(Math.cos(a) * dist, Math.sin(a) * dist);
        ctx.rotate(a + Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.068);
        ctx.quadraticCurveTo(r * 0.048, r * 0.02, 0, r * 0.06);
        ctx.quadraticCurveTo(-r * 0.048, r * 0.02, 0, -r * 0.068);
        ctx.closePath();
        ctx.fillStyle = '#29181a';
        ctx.fill();
        // Tiny seed specular highlight
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(-r * 0.012, -r * 0.01, Math.max(1, r * 0.012), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Outer border
      ctx.lineWidth = strokeW;
      ctx.strokeStyle = def.outlineColor;
      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.stroke();

      drawGlossAndRim(ctx, r, 0.34);
    } else if (level === 10) {
      // 11. 终极无敌大西瓜 (Ultimate Watermelon!) - iconic striped jade melon + curly vine + golden glow!
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.clip();

      const baseGrad = ctx.createRadialGradient(-r * 0.28, -r * 0.32, r * 0.1, 0, 0, r);
      baseGrad.addColorStop(0, '#85eb8c');
      baseGrad.addColorStop(0.45, '#35ad55');
      baseGrad.addColorStop(1, '#17612b');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(-r, -r, r * 2, r * 2);

      // Iconic hand-drawn wavy dark-emerald watermelon stripes curving from pole to pole!
      const stripeOffsets = [-0.72, -0.36, 0, 0.36, 0.72];
      for (let s = 0; s < stripeOffsets.length; s++) {
        const offset = stripeOffsets[s];
        ctx.beginPath();
        const steps = 16;
        const stripeW = r * (offset === 0 ? 0.105 : 0.088);
        // Left edge of jagged wavy stripe
        for (let i = 0; i <= steps; i++) {
          const t = (i / steps) * 2 - 1; // -1..1 top to bottom
          const y = t * r * 1.04;
          const curveX = offset * r * Math.sqrt(Math.max(0.08, 1 - t * t * 0.75));
          const zig = (i % 2 === 0 ? 1 : -1) * r * 0.032;
          const x = curveX - stripeW * 0.5 + zig;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        // Right edge going back up
        for (let i = steps; i >= 0; i--) {
          const t = (i / steps) * 2 - 1;
          const y = t * r * 1.04;
          const curveX = offset * r * Math.sqrt(Math.max(0.08, 1 - t * t * 0.75));
          const zig = (i % 2 === 0 ? -1 : 1) * r * 0.032;
          const x = curveX + stripeW * 0.5 + zig;
          ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(13, 66, 28, 0.78)';
        ctx.fill();
      }
      ctx.restore();

      // Subtle golden hero rim glow inside outline
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 1.2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 232, 128, 0.36)';
      ctx.lineWidth = Math.max(2, r * 0.032);
      ctx.stroke();
      ctx.restore();

      // Main crisp outline
      ctx.lineWidth = strokeW;
      ctx.strokeStyle = def.outlineColor;
      ctx.beginPath();
      ctx.arc(0, 0, r - strokeW * 0.4, 0, Math.PI * 2);
      ctx.stroke();

      drawGlossAndRim(ctx, r, 0.46);

      // Cute curly watermelon vine stem on top!
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.92);
      ctx.bezierCurveTo(r * 0.04, -r * 1.14, r * 0.22, -r * 1.14, r * 0.2, -r * 1.02);
      ctx.bezierCurveTo(r * 0.18, -r * 0.94, r * 0.08, -r * 0.98, r * 0.14, -r * 1.07);
      ctx.strokeStyle = '#1e6e2c';
      ctx.lineWidth = Math.max(2.6, r * 0.04);
      ctx.lineCap = 'round';
      ctx.stroke();
      drawLeaf(ctx, -r * 0.02, -r * 0.96, r * 0.32, r * 0.12, -2.55, '#8ee85a', '#308a24', '#164f10');
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * Returns a cached high-DPI offscreen canvas containing the static hand-drawn body of a fruit level.
   */
  function getBodySprite(level, radiusOverride) {
    const r = radiusOverride || Suika.FRUITS[level].radius;
    const dpr = getDevicePixelRatio();
    const key = `${level}_${Math.round(r * 10)}_${dpr}`;
    if (spriteCache.has(key)) return spriteCache.get(key);

    const pad = Math.ceil(r * 0.36) + 8;
    const logicalSize = Math.ceil((r + pad) * 2);
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(logicalSize * dpr);
    canvas.height = Math.ceil(logicalSize * dpr);

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.translate(logicalSize / 2, logicalSize / 2);
    drawFruitBody(ctx, level, r);

    const entry = { canvas, logicalSize };
    spriteCache.set(key, entry);
    return entry;
  }

  /**
   * Draws adorable kawaii rotating facial expression centered on the fruit.
   * expr: 'normal' | 'blink' | 'surprised' | 'nervous' | 'happy'
   */
  function drawFace(ctx, level, r, expr) {
    const def = Suika.FRUITS[level];
    const eyeSpread = r * 0.29;
    const eyeY = r * 0.02;
    const eyeR = Math.max(2.0, r * 0.095);
    const ink = '#2d1c19';

    ctx.save();

    // Rosy blush cheeks
    ctx.fillStyle = def.blushColor || 'rgba(255, 138, 155, 0.45)';
    ctx.beginPath();
    ctx.ellipse(-eyeSpread * 1.28, eyeY + r * 0.13, r * 0.13, r * 0.078, 0, 0, Math.PI * 2);
    ctx.ellipse(eyeSpread * 1.28, eyeY + r * 0.13, r * 0.13, r * 0.078, 0, 0, Math.PI * 2);
    ctx.fill();

    if (expr === 'surprised') {
      // Surprised sparkle/wide blink eyes on merge!
      const lw = Math.max(1.5, r * 0.048);
      ctx.strokeStyle = ink;
      ctx.fillStyle = ink;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';

      // Left eye: cute > blink wink or wide shiny sparkle
      // Draw sparkly wide eyes with big bright catchlights
      for (let side = -1; side <= 1; side += 2) {
        const ex = side * eyeSpread;
        ctx.beginPath();
        ctx.arc(ex, eyeY, eyeR * 1.18, 0, Math.PI * 2);
        ctx.fillStyle = ink;
        ctx.fill();

        // Big star-like catchlight
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - eyeR * 0.35, eyeY - eyeR * 0.35, eyeR * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex + eyeR * 0.34, eyeY + eyeR * 0.3, eyeR * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cute surprised 'O' mouth
      ctx.beginPath();
      ctx.ellipse(0, eyeY + r * 0.21, Math.max(2, r * 0.085), Math.max(2.4, r * 0.105), 0, 0, Math.PI * 2);
      ctx.fillStyle = '#d94b62';
      ctx.fill();
      ctx.lineWidth = Math.max(1.2, r * 0.035);
      ctx.strokeStyle = ink;
      ctx.stroke();
    } else if (expr === 'blink') {
      // Gentle happy curved closed eyes (natural blink)
      const lw = Math.max(1.5, r * 0.048);
      ctx.strokeStyle = ink;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      for (let side = -1; side <= 1; side += 2) {
        const ex = side * eyeSpread;
        ctx.beginPath();
        ctx.arc(ex, eyeY + eyeR * 0.25, eyeR * 0.95, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
      // Sweet tiny smile
      ctx.beginPath();
      ctx.arc(0, eyeY + r * 0.12, r * 0.11, 0.22 * Math.PI, 0.78 * Math.PI);
      ctx.stroke();
    } else if (expr === 'happy') {
      // Joyful ^ ^ eyes & big cute grin (Ultimate Watermelon / combo joy!)
      const lw = Math.max(1.7, r * 0.052);
      ctx.strokeStyle = ink;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      for (let side = -1; side <= 1; side += 2) {
        const ex = side * eyeSpread;
        ctx.beginPath();
        ctx.arc(ex, eyeY + eyeR * 0.35, eyeR * 1.05, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      }
      // Happy open smiling mouth
      ctx.beginPath();
      ctx.arc(0, eyeY + r * 0.12, r * 0.14, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.closePath();
      ctx.fillStyle = '#e05368';
      ctx.fill();
      ctx.lineWidth = Math.max(1.3, r * 0.036);
      ctx.strokeStyle = ink;
      ctx.stroke();
    } else if (expr === 'nervous') {
      // Worried eyes + wavy anxious mouth + tiny blue sweat drop (danger line warning!)
      const lw = Math.max(1.5, r * 0.046);
      ctx.strokeStyle = ink;
      ctx.fillStyle = ink;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      for (let side = -1; side <= 1; side += 2) {
        const ex = side * eyeSpread;
        // > < squeezed nervous eyes
        ctx.beginPath();
        if (side < 0) {
          ctx.moveTo(ex - eyeR * 0.8, eyeY - eyeR * 0.65);
          ctx.lineTo(ex + eyeR * 0.65, eyeY);
          ctx.lineTo(ex - eyeR * 0.8, eyeY + eyeR * 0.65);
        } else {
          ctx.moveTo(ex + eyeR * 0.8, eyeY - eyeR * 0.65);
          ctx.lineTo(ex - eyeR * 0.65, eyeY);
          ctx.lineTo(ex + eyeR * 0.8, eyeY + eyeR * 0.65);
        }
        ctx.stroke();
      }
      // Wavy worried mouth
      const mw = r * 0.15;
      const my = eyeY + r * 0.22;
      ctx.beginPath();
      ctx.moveTo(-mw, my);
      ctx.quadraticCurveTo(-mw * 0.5, my - r * 0.055, 0, my);
      ctx.quadraticCurveTo(mw * 0.5, my + r * 0.055, mw, my);
      ctx.stroke();

      // Cute blue sweat drop on upper-right forehead
      const sx = eyeSpread * 1.45;
      const sy = eyeY - r * 0.34;
      const sr = Math.max(2.2, r * 0.08);
      ctx.beginPath();
      ctx.moveTo(sx, sy - sr * 1.45);
      ctx.quadraticCurveTo(sx + sr * 1.1, sy + sr * 0.3, sx, sy + sr);
      ctx.quadraticCurveTo(sx - sr * 1.1, sy + sr * 0.3, sx, sy - sr * 1.45);
      ctx.closePath();
      ctx.fillStyle = '#5ec8ff';
      ctx.fill();
      ctx.lineWidth = Math.max(0.9, r * 0.022);
      ctx.strokeStyle = '#1f7ab8';
      ctx.stroke();
    } else {
      // Normal adorable shiny dark eyes + gentle smile
      for (let side = -1; side <= 1; side += 2) {
        const ex = side * eyeSpread;
        ctx.beginPath();
        ctx.arc(ex, eyeY, eyeR, 0, Math.PI * 2);
        ctx.fillStyle = ink;
        ctx.fill();

        // Twin glossy white catchlights
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - eyeR * 0.32, eyeY - eyeR * 0.32, eyeR * 0.38, 0, Math.PI * 2);
        ctx.fill();
        if (r >= 26) {
          ctx.beginPath();
          ctx.arc(ex + eyeR * 0.28, eyeY + eyeR * 0.28, eyeR * 0.17, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Cute curved smile (slightly cat/sweet curve on bigger fruits)
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(1.4, r * 0.044);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, eyeY + r * 0.11, r * 0.115, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Renders a full fruit (body + animated expression) at (x, y), rotated by `angle`,
   * with optional squash/stretch `(scaleX, scaleY)` and `radiusOverride`.
   */
  function drawFruit(ctx, opts) {
    const level = opts.level;
    const x = opts.x;
    const y = opts.y;
    const angle = opts.angle || 0;
    const scaleX = opts.scaleX == null ? 1 : opts.scaleX;
    const scaleY = opts.scaleY == null ? 1 : opts.scaleY;
    const expr = opts.expr || 'normal';
    const r = opts.radius || Suika.FRUITS[level].radius;
    const alpha = opts.alpha == null ? 1 : opts.alpha;

    const sprite = getBodySprite(level, r);

    ctx.save();
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (scaleX !== 1 || scaleY !== 1) {
      ctx.scale(scaleX, scaleY);
    }

    // Subtle soft contact drop shadow for tactile depth
    if (opts.shadow) {
      ctx.save();
      ctx.shadowColor = 'rgba(72, 42, 18, 0.18)';
      ctx.shadowBlur = Math.max(4, r * 0.14);
      ctx.shadowOffsetY = Math.max(2, r * 0.06);
      ctx.drawImage(
        sprite.canvas,
        -sprite.logicalSize / 2,
        -sprite.logicalSize / 2,
        sprite.logicalSize,
        sprite.logicalSize
      );
      ctx.restore();
    } else {
      ctx.drawImage(
        sprite.canvas,
        -sprite.logicalSize / 2,
        -sprite.logicalSize / 2,
        sprite.logicalSize,
        sprite.logicalSize
      );
    }

    drawFace(ctx, level, r, expr);
    ctx.restore();
  }

  /**
   * Renders a crisp miniature icon of a fruit onto a small UI canvas (for Next preview,
   * 11-level evolution strip, and Game Over achievement badge).
   */
  function renderFruitIcon(canvas, level, expr) {
    const cssW = canvas.clientWidth || Number(canvas.getAttribute('width')) || 40;
    const cssH = canvas.clientHeight || Number(canvas.getAttribute('height')) || 40;
    const dpr = getDevicePixelRatio();
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const iconRadius = Math.min(cssW, cssH) * 0.38;
    drawFruit(ctx, {
      level,
      x: cssW / 2,
      y: cssH / 2 + iconRadius * 0.08,
      angle: 0,
      radius: iconRadius,
      expr: expr || (level === 10 ? 'happy' : 'normal'),
      shadow: false,
    });
  }

  function clearCache() {
    spriteCache.clear();
  }

  Suika.Renderer = {
    drawFruit,
    drawFruitBody,
    drawFace,
    renderFruitIcon,
    clearCache,
  };
})(window);
