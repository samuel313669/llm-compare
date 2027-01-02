// 程序化 Canvas 贴图（全部自绘，无外部资源）
import * as THREE from 'three';
import { canvasTex, mulberry32, fbm2, clamp } from './utils.js';

function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// 混凝土岸壁（1024×512，纵向对应 y=-3..1.7；水面在距顶 36% 处）
export function texConcreteWall(seed = 11) {
  return canvasTex(1024, 512, (g, w, h) => {
    const rnd = mulberry32(seed);
    const yDry = h * 0.36, yTide = h * 0.50, yAlgae = h * 0.64;
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#e6eae5');
    gr.addColorStop(0.34, '#dbe3df');
    gr.addColorStop(0.37, '#d3dfd8');
    gr.addColorStop(0.47, '#bdd3cb');
    gr.addColorStop(0.51, '#a2c1b6');
    gr.addColorStop(0.57, '#84aaa0');
    gr.addColorStop(0.64, '#6b9993');
    gr.addColorStop(0.72, '#53878b');
    gr.addColorStop(1.0, '#3d6f7e');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);

    // 大块混凝土砌块：横向 4 层，竖缝错开
    const courses = [0, 92, 176, 262, 350, 440, 512];
    g.lineWidth = 3;
    for (let i = 0; i < courses.length - 1; i++) {
      const y0 = courses[i], y1 = courses[i + 1];
      // 每层轻微色差
      g.fillStyle = rgba(rnd() > 0.5 ? '#ffffff' : '#3f6b6b', 0.035 + rnd() * 0.03);
      g.fillRect(0, y0, w, y1 - y0);
      // 水平缝
      g.strokeStyle = rgba('#50706f', 0.42); g.beginPath(); g.moveTo(0, y0); g.lineTo(w, y0); g.stroke();
      g.strokeStyle = rgba('#ffffff', 0.25); g.beginPath(); g.moveTo(0, y0 + 3); g.lineTo(w, y0 + 3); g.stroke();
      // 竖缝
      const bw = 150 + (i % 2) * 46;
      const off = (i * 83) % bw;
      for (let x = off; x < w; x += bw) {
        g.strokeStyle = rgba('#4c6c6c', 0.34);
        g.beginPath(); g.moveTo(x, y0); g.lineTo(x + (rnd() - 0.5) * 4, y1); g.stroke();
      }
    }
    // 混凝土斑驳 / 气孔
    for (let i = 0; i < 900; i++) {
      const x = rnd() * w, y = rnd() * h * 0.75;
      const a = 0.03 + rnd() * 0.07;
      g.fillStyle = rgba(rnd() > 0.45 ? '#ffffff' : '#42605f', a);
      const r = 2 + rnd() * 16;
      g.beginPath(); g.ellipse(x, y, r * (1 + rnd()), r * 0.5, rnd() * 3, 0, 7); g.fill();
    }
    for (let i = 0; i < 260; i++) {
      g.fillStyle = rgba('#35504f', 0.15 + rnd() * 0.2);
      g.beginPath(); g.arc(rnd() * w, rnd() * yDry * 1.05, 0.8 + rnd() * 2.2, 0, 7); g.fill();
    }
    // 潮位线：几道深浅不一的波浪形潮痕
    for (let k = 0; k < 4; k++) {
      const base = yTide - 26 + k * 13 + (rnd() - 0.5) * 8;
      g.strokeStyle = rgba(k < 2 ? '#70988f' : '#44696b', 0.28 + 0.12 * k);
      g.lineWidth = 3 + rnd() * 5;
      g.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const y = base + Math.sin(x * 0.016 + k * 2.1) * 6 + Math.sin(x * 0.045 + k) * 3;
        if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    // 绿色藻带（潮间带下方）
    for (let i = 0; i < 420; i++) {
      const x = rnd() * w, y = yTide + 20 + rnd() * (h - yTide - 30);
      g.fillStyle = rgba(rnd() > 0.5 ? '#4f7d5d' : '#2f5f5a', 0.10 + rnd() * 0.2);
      g.beginPath(); g.ellipse(x, y, 6 + rnd() * 26, 4 + rnd() * 14, 0, 0, 7); g.fill();
    }
    // 从潮线向下淌的水渍
    for (let i = 0; i < 90; i++) {
      const x = rnd() * w, y0 = yDry - 30 + rnd() * 50, len = 24 + rnd() * 130;
      const grd = g.createLinearGradient(0, y0, 0, y0 + len);
      grd.addColorStop(0, rgba('#40605f', 0.22)); grd.addColorStop(1, rgba('#40605f', 0));
      g.fillStyle = grd; g.fillRect(x, y0, 1.5 + rnd() * 3.5, len);
    }
    // 锈迹滴痕
    for (let i = 0; i < 14; i++) {
      const x = rnd() * w, y0 = yDry - 50 + rnd() * 80, len = 30 + rnd() * 70;
      const grd = g.createLinearGradient(0, y0, 0, y0 + len);
      grd.addColorStop(0, rgba('#a56a3c', 0.28)); grd.addColorStop(1, rgba('#a56a3c', 0));
      g.fillStyle = grd; g.fillRect(x, y0, 2 + rnd() * 3, len);
    }
    // 藤壶 / 牡蛎壳：聚集在潮线上下
    for (let c = 0; c < 26; c++) {
      const cx = rnd() * w, cy = yTide - 24 + rnd() * 98;
      const n = 5 + Math.floor(rnd() * 9);
      const density = 10 + rnd() * 26;
      for (let i = 0; i < n; i++) {
        const x = cx + (rnd() - 0.5) * density * 2, y = cy + (rnd() - 0.5) * density;
        const r = 2.2 + rnd() * 4.2;
        const oyster = rnd() > 0.72;
        g.fillStyle = oyster ? rgba('#6f7a70', 0.85) : rgba(rnd() > 0.4 ? '#e9e8db' : '#c9c9b8', 0.9);
        g.beginPath(); g.ellipse(x, y, r * (oyster ? 1.5 : 1), r * 0.85, rnd(), 0, 7); g.fill();
        g.fillStyle = rgba('#3b4c4a', 0.55);
        g.beginPath(); g.arc(x, y, r * 0.28, 0, 7); g.fill();
      }
    }
    // 中缝水渍加深
    g.fillStyle = rgba('#3a6e74', 0.25); g.fillRect(0, yAlgae + 18, w, h - yAlgae - 18);
    // 底部更暗
    const gr2 = g.createLinearGradient(0, h * 0.72, 0, h);
    gr2.addColorStop(0, 'rgba(20,60,75,0)'); gr2.addColorStop(1, 'rgba(20,60,75,0.5)');
    g.fillStyle = gr2; g.fillRect(0, h * 0.72, w, h * 0.28);
  });
}

// 底座外侧剖面（混凝土断面：层理 + 骨料 + 潮痕），512×512 可平铺
export function texSection(seed = 23) {
  return canvasTex(512, 512, (g, w, h) => {
    const rnd = mulberry32(seed);
    g.fillStyle = '#cfd9d4'; g.fillRect(0, 0, w, h);
    // 层理
    const layerH = 64;
    for (let y = 0; y < h; y += layerH) {
      const k = rnd();
      g.fillStyle = rgba(k > 0.5 ? '#ffffff' : '#366063', 0.05 + rnd() * 0.07);
      g.fillRect(0, y, w, layerH);
      g.strokeStyle = rgba('#46696a', 0.35); g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
      g.strokeStyle = rgba('#ffffff', 0.3); g.beginPath(); g.moveTo(0, y + 2.5); g.lineTo(w, y + 2.5); g.stroke();
      // 竖向分块
      const off = (y / layerH * 97) % 128;
      for (let x = off; x < w; x += 128) {
        g.strokeStyle = rgba('#46696a', 0.28); g.lineWidth = 2;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + layerH); g.stroke();
      }
    }
    // 骨料小石子
    for (let i = 0; i < 520; i++) {
      const x = rnd() * w, y = rnd() * h;
      const r = 1.2 + rnd() * 3.6;
      g.fillStyle = rgba(rnd() > 0.5 ? '#8fa6a2' : '#f4f6ef', 0.35 + rnd() * 0.35);
      g.beginPath(); g.ellipse(x, y, r * (1 + rnd()), r * 0.75, rnd() * 3, 0, 7); g.fill();
    }
    // 斑驳
    for (let i = 0; i < 260; i++) {
      g.fillStyle = rgba(rnd() > 0.5 ? '#ffffff' : '#3c6062', 0.03 + rnd() * 0.05);
      g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 8 + rnd() * 30, 5 + rnd() * 18, rnd() * 3, 0, 7); g.fill();
    }
    // 底部偏深青色（水下）
    const gr = g.createLinearGradient(0, h * 0.6, 0, h);
    gr.addColorStop(0, 'rgba(40,95,100,0)'); gr.addColorStop(1, 'rgba(40,95,100,0.42)');
    g.fillStyle = gr; g.fillRect(0, h * 0.6, w, h * 0.4);
  }, { repeat: [1, 1] });
}

// 码头面湿润水泥（512×512 可平铺：2×2 大板 + 接缝 + 水渍）
export function texConcreteTop(seed = 37) {
  return canvasTex(512, 512, (g, w, h) => {
    const rnd = mulberry32(seed);
    g.fillStyle = '#dfe5e2'; g.fillRect(0, 0, w, h);
    const half = w / 2;
    for (let i = 0; i < 700; i++) {
      const x = rnd() * w, y = rnd() * h;
      const a = 0.015 + rnd() * 0.035;
      g.fillStyle = rgba(rnd() > 0.5 ? '#ffffff' : '#5f8282', a);
      const r = 3 + rnd() * 22;
      g.beginPath(); g.ellipse(x, y, r * (1 + rnd() * 0.6), r * 0.55, rnd() * 3, 0, 7); g.fill();
    }
    // 湿痕 / 水渍
    for (let i = 0; i < 18; i++) {
      const x = rnd() * w, y = rnd() * h;
      const r = 26 + rnd() * 70;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, rgba('#8fb2b0', 0.10)); gr.addColorStop(1, rgba('#8fb2b0', 0));
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    // 接缝（2×2 板）
    g.strokeStyle = rgba('#5d7b7b', 0.55); g.lineWidth = 3;
    for (let k = 0; k <= 2; k++) {
      g.beginPath(); g.moveTo(k * half, 0); g.lineTo(k * half, h); g.stroke();
      g.beginPath(); g.moveTo(0, k * half); g.lineTo(w, k * half); g.stroke();
    }
    g.strokeStyle = rgba('#ffffff', 0.4); g.lineWidth = 1.5;
    for (let k = 0; k <= 2; k++) {
      g.beginPath(); g.moveTo(k * half + 3, 0); g.lineTo(k * half + 3, h); g.stroke();
      g.beginPath(); g.moveTo(0, k * half + 3); g.lineTo(w, k * half + 3); g.stroke();
    }
    // 细裂纹
    for (let c = 0; c < 8; c++) {
      let x = rnd() * w, y = rnd() * h;
      g.strokeStyle = rgba('#426262', 0.35); g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < 6; s++) { x += (rnd() - 0.3) * 26; y += (rnd() - 0.5) * 22; g.lineTo(x, y); }
      g.stroke();
    }
  }, { repeat: [1, 1] });
}

// 滑道面：湿润水泥 + 底部青苔
export function texSlipway(seed = 41) {
  return canvasTex(256, 512, (g, w, h) => {
    const rnd = mulberry32(seed);
    g.fillStyle = '#d5ded9'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) {
      g.fillStyle = rgba(rnd() > 0.5 ? '#ffffff' : '#4e7474', 0.03 + rnd() * 0.07);
      const r = 2 + rnd() * 16;
      g.beginPath(); g.ellipse(rnd() * w, rnd() * h, r, r * 0.6, rnd() * 3, 0, 7); g.fill();
    }
    // 横向防滑刻槽
    g.strokeStyle = rgba('#5c7c7c', 0.28); g.lineWidth = 2;
    for (let y = 20; y < h; y += 34) { g.beginPath(); g.moveTo(6, y); g.lineTo(w - 6, y); g.stroke(); }
    // 末端（水下）青苔
    const gr = g.createLinearGradient(0, h * 0.62, 0, h);
    gr.addColorStop(0, 'rgba(92,140,116,0)'); gr.addColorStop(1, 'rgba(74,125,104,0.85)');
    g.fillStyle = gr; g.fillRect(0, h * 0.62, w, h * 0.38);
    // 水面线
    g.strokeStyle = rgba('#f2fbf6', 0.5); g.lineWidth = 4;
    g.beginPath(); g.moveTo(0, h * 0.78); g.lineTo(w, h * 0.78); g.stroke();
  });
}

// 黄黑斜纹警示条（可横向平铺）
export function texHazard() {
  return canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#f2c230'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2a2f33';
    for (let x = -h; x < w + h; x += 64) {
      g.beginPath();
      g.moveTo(x, 0); g.lineTo(x + 32, 0); g.lineTo(x + 32 + h, h); g.lineTo(x + h, h);
      g.closePath(); g.fill();
    }
    // 磨损掉漆
    const rnd = mulberry32(7);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = rgba(rnd() > 0.5 ? '#cfd7d2' : '#8b9591', 0.25 + rnd() * 0.5);
      const x = rnd() * w, y = rnd() * h;
      g.beginPath(); g.ellipse(x, y, 2 + rnd() * 10, 1 + rnd() * 4, rnd() * 3, 0, 7); g.fill();
    }
    // 湿润感
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(255,255,255,0.12)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(20,40,45,0.18)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, { repeat: [1, 1] });
}

// 屋瓦（日式蓝灰瓦片，256 可平铺）
export function texRoofTiles(seed = 53) {
  return canvasTex(256, 256, (g, w, h) => {
    const rnd = mulberry32(seed);
    g.fillStyle = '#4f6b7a'; g.fillRect(0, 0, w, h);
    const rows = 8, cols = 8;
    const rh = h / rows, cw = w / cols;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw + (r % 2 ? cw / 2 : 0), y = r * rh;
        // 瓦垄高光
        const gr = g.createLinearGradient(x, 0, x + cw, 0);
        gr.addColorStop(0, rgba('#2c4453', 0.65));
        gr.addColorStop(0.42, rgba('#7e9dac', 0.85));
        gr.addColorStop(0.6, rgba('#a9c3cc', 0.75));
        gr.addColorStop(1, rgba('#3a5566', 0.7));
        g.fillStyle = gr; g.fillRect(x, y, cw, rh - 1);
        g.fillStyle = rgba('#223947', 0.5); g.fillRect(x, y + rh - 4, cw, 4);
      }
    }
    for (let i = 0; i < 120; i++) {
      g.fillStyle = rgba(rnd() > 0.5 ? '#c9dde0' : '#1e3440', 0.08 + rnd() * 0.12);
      g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 4 + rnd() * 14, 2 + rnd() * 5, 0, 0, 7); g.fill();
    }
  }, { repeat: [1, 1] });
}

// 木板（棕褐木纹，可平铺）
export function texWood(seed = 61, base = '#bb9166', dark = '#7f5a3c') {
  return canvasTex(256, 256, (g, w, h) => {
    const rnd = mulberry32(seed);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const planks = 5, pw = h / planks;
    for (let i = 0; i < planks; i++) {
      g.fillStyle = rgba(rnd() > 0.5 ? '#ffffff' : dark, 0.08 + rnd() * 0.08);
      g.fillRect(0, i * pw, w, pw - 2);
      g.strokeStyle = rgba(dark, 0.65); g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(0, i * pw); g.lineTo(w, i * pw); g.stroke();
      // 木纹
      for (let k = 0; k < 12; k++) {
        g.strokeStyle = rgba(dark, 0.15 + rnd() * 0.2); g.lineWidth = 1;
        const y = i * pw + 4 + rnd() * (pw - 8);
        g.beginPath(); g.moveTo(0, y);
        for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * 0.05 + k) * 2.5);
        g.stroke();
      }
    }
  }, { repeat: [1, 1] });
}

// 简易沙/海床贴图
export function texSeabed(seed = 71) {
  return canvasTex(512, 512, (g, w, h) => {
    const rnd = mulberry32(seed);
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#a7cbb9'); gr.addColorStop(0.5, '#8fbdb2'); gr.addColorStop(1, '#7fb0ad');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = rgba(rnd() > 0.5 ? '#e9f3e2' : '#3f7d83', 0.05 + rnd() * 0.12);
      const r = 3 + rnd() * 30;
      g.beginPath(); g.ellipse(rnd() * w, rnd() * h, r * 1.8, r * 0.5, rnd() * 0.6 - 0.3, 0, 7); g.fill();
    }
    // 沙纹
    for (let y = 0; y < h; y += 26) {
      g.strokeStyle = rgba('#4d8688', 0.16); g.lineWidth = 3;
      g.beginPath();
      for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.03 + y) * 6);
      g.stroke();
    }
  }, { repeat: [2, 2] });
}

// 复制贴图并设置平铺重复
export function repTex(tex, rx, ry = 1) {
  const t = tex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}