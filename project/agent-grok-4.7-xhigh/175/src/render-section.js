(function (root) {
  const TS = (root.TectonicSim = root.TectonicSim || {});
  const M = TS.math;
  const SKY = 0.14;

  function tempColor(t) {
    const u = M.clamp((t - 200) / 2200, 0, 1);
    const r = Math.round(M.lerp(18, 255, Math.pow(u, 0.75)));
    const g = Math.round(M.lerp(28, 140, u) + (u > 0.7 ? 40 : 0));
    const b = Math.round(M.lerp(72, 28, u));
    return [r, g, b];
  }

  function xMap(x, w, cam) {
    return (x - cam) * w;
  }

  function yOf(z, h) {
    return (SKY + M.clamp(z, 0, 1) * (1 - SKY)) * h;
  }

  function renderSection(canvas, sim) {
    const fit = TS.renderMap.fitCanvas(canvas);
    const w = fit.w;
    const h = fit.h;
    const ctx = canvas.getContext('2d');
    const cam = sim.sectionCam;
    const mantle = sim.mantle;
    const b = sim.boundary;
    const mode = b.mode;
    const ground = yOf(0.03, h);

    const img = ctx.createImageData(w, h);
    const data = img.data;
    for (let py = 0; py < h; py++) {
      const yn = py / (h - 1);
      for (let px = 0; px < w; px++) {
        let rgb;
        if (yn < SKY) {
          rgb = [10, 16, 28];
        } else {
          const z = (yn - SKY) / (1 - SKY);
          const x = cam + px / (w - 1);
          const t = TS.mantle.sampleTemp(mantle, M.clamp(x, 0, 1), z);
          const melt = TS.mantle.meltFraction(t, z);
          rgb = tempColor(t);
          if (z < 0.03) rgb = [18, 42, 78];
          else if (mode === 'convergent-continent' && z < 0.14 && x > 0.28 && x < 0.78) {
            rgb = [92, 68, 42];
          } else if (z < 0.035 && mode.indexOf('convergent') === 0 && x < 0.48) {
            rgb = [28, 36, 48];
          } else if (z < 0.09 && x > 0.5 && mode !== 'divergent') {
            rgb = [78, 60, 40];
          } else if (z < 0.18) {
            rgb = [rgb[0] * 0.45 + 30, rgb[1] * 0.4 + 24, rgb[2] * 0.4 + 28];
          }
          if (melt > 0.15 && z > 0.04) {
            rgb = [
              Math.round(M.lerp(rgb[0], 255, melt)),
              Math.round(M.lerp(rgb[1], 120, melt * 0.7)),
              Math.round(M.lerp(rgb[2], 30, melt)),
            ];
          }
        }
        const i = (py * w + px) * 4;
        data[i] = rgb[0];
        data[i + 1] = rgb[1];
        data[i + 2] = rgb[2];
        data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    function layerLine(z, label, col) {
      const y = yOf(z, h);
      ctx.strokeStyle = col;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(243,230,212,0.75)';
      ctx.font = `${Math.max(10, w / 90)}px sans-serif`;
      ctx.fillText(label, 8, y - 4);
    }
    layerLine(0.03, '洋面 / 地表', 'rgba(122,162,224,0.45)');
    layerLine(0.16, '岩石圈底界', 'rgba(232,160,74,0.35)');
    layerLine(0.42, '软流圈 / 上地幔', 'rgba(232,160,74,0.28)');
    layerLine(0.7, '410–660 km 过渡带', 'rgba(122,162,224,0.28)');

    ctx.strokeStyle = 'rgba(255,196,120,0.55)';
    ctx.lineWidth = 1.1;
    for (const pt of mantle.particles) {
      const x = xMap(pt.x, w, cam);
      const y = yOf(pt.z, h);
      const vel = TS.mantle.velocity(pt.x, pt.z, sim.mantlePower, mantle.plumeX, mantle.plumeOn);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + vel.u * w * 0.35, y + vel.w * h * 0.28);
      ctx.stroke();
    }

    if (sim.layers.isotherms) {
      const segs = TS.mantle.isotherms(mantle, [800, 1200, 1400, 1600]);
      for (const s of segs) {
        ctx.strokeStyle = s.level >= 1400 ? 'rgba(255,140,60,0.55)' : 'rgba(255,220,160,0.28)';
        ctx.beginPath();
        ctx.moveTo(xMap(s.a[0], w, cam), yOf(s.a[1], h));
        ctx.lineTo(xMap(s.b[0], w, cam), yOf(s.b[1], h));
        ctx.stroke();
      }
    }

    if (mode === 'divergent') drawRidge(ctx, w, h, cam, sim, ground);
    else if (mode === 'transform') drawTransform(ctx, w, h, cam, sim, ground);
    else drawConvergent(ctx, w, h, cam, sim, ground);

    if (sim.layers.heatflow && mode === 'divergent') {
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        const x = i / 80;
        const age = TS.boundary.crustAgeAt(b, x);
        const q = TS.boundary.heatFlow(age);
        const px = xMap(x, w, cam);
        const py = h * 0.92 - (q / 220) * h * 0.16;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = '#ffb060';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,176,96,0.85)';
      ctx.fillText('热流密度 q(t)', 12, h * 0.76);
    }

    for (const wave of sim.seismo.waves) {
      drawWave(ctx, w, h, cam, wave, '#9fd0ff', wave.pR, 1.4);
      drawWave(ctx, w, h, cam, wave, '#ffb060', wave.sR, 2.1);
      drawWave(ctx, w, h, cam, wave, '#e07050', wave.rR, 1.2);
    }

    const st = sim.seismo.stationX;
    const sx = xMap(st, w, cam);
    ctx.fillStyle = '#f3e6d4';
    ctx.beginPath();
    ctx.moveTo(sx, ground);
    ctx.lineTo(sx - 7, ground - 12);
    ctx.lineTo(sx + 7, ground - 12);
    ctx.fill();
    ctx.fillRect(sx - 1.5, ground - 22, 3, 12);

    ctx.fillStyle = 'rgba(243,230,212,0.8)';
    ctx.font = `${Math.max(11, w / 84)}px sans-serif`;
    ctx.fillText(modeLabel(mode), 12, h - 10);
  }

  function modeLabel(mode) {
    return {
      'convergent-ocean-continent': '洋-陆俯冲 · 海沟 / 贝尼奥夫带 / 陆缘火山弧',
      'convergent-ocean-ocean': '洋-洋汇聚 · 岛弧岩浆作用',
      'convergent-continent': '陆-陆碰撞 · 地壳加厚与逆冲造山',
      divergent: '洋中脊离散 · 减压熔融与对称扩张',
      transform: '转换断层 · 粘滑应力循环',
    }[mode] || mode;
  }

  function drawWave(ctx, w, h, cam, wave, color, r, lw) {
    if (r <= 0) return;
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(xMap(wave.x, w, cam), yOf(wave.z, h), r * w, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawConvergent(ctx, w, h, cam, sim, ground) {
    const b = sim.boundary;
    const mode = b.mode;

    if (mode !== 'convergent-continent') {
      ctx.strokeStyle = '#16386e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(xMap(0.42, w, cam), ground);
      ctx.quadraticCurveTo(xMap(0.48, w, cam), yOf(0.09, h), xMap(0.54, w, cam), ground + 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(28, 36, 52, 0.95)';
      ctx.lineWidth = Math.max(10, w * 0.018);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(xMap(0.46, w, cam), yOf(0.04, h));
      ctx.quadraticCurveTo(xMap(0.58, w, cam), yOf(0.28, h), xMap(0.72, w, cam), yOf(0.62, h));
      ctx.stroke();
      ctx.lineWidth = Math.max(3, w * 0.004);
      ctx.strokeStyle = 'rgba(90, 130, 180, 0.55)';
      ctx.beginPath();
      ctx.moveTo(xMap(0.46, w, cam), yOf(0.04, h));
      ctx.quadraticCurveTo(xMap(0.58, w, cam), yOf(0.28, h), xMap(0.72, w, cam), yOf(0.62, h));
      ctx.stroke();
    }

    if (mode === 'convergent-continent') {
      ctx.fillStyle = '#7a5a38';
      ctx.beginPath();
      ctx.moveTo(xMap(0.18, w, cam), ground);
      ctx.lineTo(xMap(0.48, w, cam), ground);
      ctx.lineTo(xMap(0.52, w, cam), yOf(0.16 + b.crustThick / 400, h));
      ctx.lineTo(xMap(0.22, w, cam), yOf(0.12, h));
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#8a6840';
      ctx.beginPath();
      ctx.moveTo(xMap(0.5, w, cam), ground);
      ctx.lineTo(xMap(0.86, w, cam), ground);
      ctx.lineTo(xMap(0.82, w, cam), yOf(0.12, h));
      ctx.lineTo(xMap(0.52, w, cam), yOf(0.16 + b.crustThick / 400, h));
      ctx.closePath();
      ctx.fill();

      const elev = (b.elevation / 8848) * h * 0.13;
      ctx.fillStyle = '#c4a36a';
      ctx.beginPath();
      ctx.moveTo(xMap(0.3, w, cam), ground);
      for (let i = 0; i <= 24; i++) {
        const x = 0.3 + i * 0.02;
        const y = ground - elev * Math.sin((i / 24) * Math.PI) * (0.72 + 0.28 * Math.sin(i * 0.9 + b.fold * 8));
        ctx.lineTo(xMap(x, w, cam), y);
      }
      ctx.lineTo(xMap(0.78, w, cam), ground);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(224,112,80,0.9)';
      ctx.lineWidth = 1.6;
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.moveTo(xMap(0.4 + k * 0.07, w, cam), ground);
        ctx.lineTo(xMap(0.5 + k * 0.07 + b.thrust * 0.04, w, cam), yOf(0.12, h));
        ctx.stroke();
      }
    } else {
      const vx = mode === 'convergent-ocean-ocean' ? 0.64 : 0.66;
      const peak = ground - (28 + b.magma * 30 + b.eruption * 16);
      ctx.fillStyle = '#6d4e32';
      ctx.beginPath();
      ctx.moveTo(xMap(vx - 0.09, w, cam), ground);
      ctx.lineTo(xMap(vx, w, cam), peak);
      ctx.lineTo(xMap(vx + 0.09, w, cam), ground);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3a2a1c';
      ctx.beginPath();
      ctx.moveTo(xMap(vx - 0.018, w, cam), peak + 10);
      ctx.lineTo(xMap(vx, w, cam), peak - 2);
      ctx.lineTo(xMap(vx + 0.018, w, cam), peak + 10);
      ctx.fill();
      const glow = ctx.createRadialGradient(xMap(vx, w, cam), yOf(0.12, h), 4, xMap(vx, w, cam), yOf(0.12, h), 28 + b.magma * 22);
      glow.addColorStop(0, `rgba(255,150,50,${0.75 + b.magma * 0.2})`);
      glow.addColorStop(1, 'rgba(255,80,20,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(xMap(vx, w, cam), yOf(0.12, h), 22 + b.magma * 20, 14 + b.magma * 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffd08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(xMap(vx, w, cam), yOf(0.12, h));
      ctx.lineTo(xMap(vx, w, cam), peak + 6);
      ctx.stroke();
      if (b.eruption > 0.05) {
        ctx.fillStyle = `rgba(70,62,58,${0.2 + b.eruption * 0.45})`;
        ctx.beginPath();
        ctx.ellipse(xMap(vx + 0.01, w, cam), peak - 18 - b.eruption * 18, 16 + b.eruption * 10, 22 + b.eruption * 16, -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(255,180,70,${Math.min(1, b.eruption)})`;
        ctx.beginPath();
        ctx.arc(xMap(vx, w, cam), peak - 4, 4 + b.eruption * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const a of b.ash) {
        ctx.fillStyle = `rgba(210,190,160,${a.life})`;
        ctx.fillRect(xMap(a.x, w, cam), yOf(Math.max(0, a.z), h) - 8, 2.2, 2.2);
      }
      if (b.lava > 0) {
        ctx.strokeStyle = `rgba(255,90,30,${b.lava})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(xMap(vx, w, cam), peak + 6);
        ctx.quadraticCurveTo(xMap(vx + 0.04, w, cam), ground, xMap(vx + 0.1, w, cam), ground + 2);
        ctx.stroke();
      }
    }

    if (sim.layers.quakes) {
      for (const q of b.benioff) {
        ctx.fillStyle = q.depth > 300 ? '#7aa2e0' : q.depth > 70 ? '#e8a04a' : '#f3e6d4';
        ctx.beginPath();
        ctx.arc(xMap(q.x, w, cam), yOf(q.z, h), 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawRidge(ctx, w, h, cam, sim, ground) {
    const b = sim.boundary;
    ctx.fillStyle = '#243044';
    ctx.beginPath();
    ctx.moveTo(xMap(0.46, w, cam), ground);
    ctx.lineTo(xMap(0.5, w, cam), ground - 10);
    ctx.lineTo(xMap(0.54, w, cam), ground);
    ctx.lineTo(xMap(0.53, w, cam), yOf(0.07, h));
    ctx.lineTo(xMap(0.47, w, cam), yOf(0.07, h));
    ctx.fill();

    if (sim.layers.geomag) {
      let xL = 0.5;
      let xR = 0.5;
      for (let i = 0; i < b.stripes.length; i++) {
        const s = b.stripes[i];
        const ww = 0.012 + s.age * 0.0015;
        ctx.fillStyle = s.polarity > 0 ? 'rgba(232,160,74,0.7)' : 'rgba(30,58,110,0.82)';
        ctx.fillRect(xMap(xR, w, cam), ground, ww * w, h * 0.03);
        ctx.fillRect(xMap(xL - ww, w, cam), ground, ww * w, h * 0.03);
        xR += ww;
        xL -= ww;
      }
    }

    ctx.fillStyle = `rgba(255,120,40,${0.4 + b.magma * 0.4})`;
    ctx.beginPath();
    ctx.ellipse(xMap(0.5, w, cam), yOf(0.12, h), 22, 28, 0, 0, Math.PI * 2);
    ctx.fill();

    if (sim.layers.heatflow) {
      ctx.fillStyle = 'rgba(243,230,212,0.7)';
      ctx.fillText('洋壳年龄 →', xMap(0.78, w, cam), ground + 16);
    }
  }

  function drawTransform(ctx, w, h, cam, sim, ground) {
    const b = sim.boundary;
    const stress = M.clamp(b.stress / Math.max(0.2, sim.friction), 0, 1.2);
    const col = `rgb(${Math.round(80 + stress * 160)},${Math.round(90 - stress * 40)},${Math.round(70 - stress * 30)})`;
    ctx.fillStyle = col;
    ctx.fillRect(xMap(0.485, w, cam), ground, w * 0.03, h * 0.26);
    ctx.strokeStyle = '#7aa2e0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(xMap(0.5, w, cam), ground);
    ctx.lineTo(xMap(0.5 + b.slip * 0.02, w, cam), yOf(0.32, h));
    ctx.stroke();

    ctx.strokeStyle = '#ffd08a';
    for (let i = 0; i < 7; i++) {
      const y = yOf(0.05 + i * 0.03, h);
      const bend = b.strain * 18;
      ctx.beginPath();
      ctx.moveTo(xMap(0.28, w, cam), y);
      ctx.quadraticCurveTo(xMap(0.5, w, cam), y + (i % 2 ? bend : -bend), xMap(0.72, w, cam), y);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(243,230,212,0.85)';
    ctx.fillText('剪应力 ' + b.stress.toFixed(2) + ' / μ ' + sim.friction.toFixed(2), 12, yOf(0.4, h));
    if (b.ruptureFlash > 0) {
      ctx.fillStyle = `rgba(255,220,160,${b.ruptureFlash * 0.35})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  TS.renderSection = { renderSection, SKY };
})(globalThis);
