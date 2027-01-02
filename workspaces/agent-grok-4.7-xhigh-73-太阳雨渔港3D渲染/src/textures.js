import * as THREE from 'three';
import { canvasTex, hash, hash2, noiseFill, clamp } from './utils.js';

const FONT = '"Yu Gothic", "Meiryo", "Microsoft YaHei", "PingFang SC", sans-serif';

export function makeGradientMap() {
  const data = new Uint8Array([96, 148, 196, 230, 255]);
  const tex = new THREE.DataTexture(data, 5, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

export function concreteTex(seed = 2) {
  return canvasTex(512, 512, (g, w, h) => {
    noiseFill(g, w, h, [206, 210, 206], 28, seed);
    g.globalAlpha = 0.18;
    for (let i = 0; i < 18; i++) {
      g.fillStyle = i % 2 ? '#9aa8a4' : '#e8ece8';
      g.beginPath();
      g.ellipse(hash(i + seed) * w, hash(i * 3.1 + seed) * h, 40 + hash(i) * 90, 18 + hash(i + 2) * 40, hash(i) * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 0.22;
    g.strokeStyle = '#8b9692';
    g.lineWidth = 1;
    for (let i = 0; i < 40; i++) {
      g.beginPath();
      g.moveTo(hash(i + 9) * w, hash(i + 4) * h);
      g.lineTo(hash(i + 9) * w + 30, hash(i + 4) * h + 8);
      g.stroke();
    }
    g.globalAlpha = 1;
  });
}

export function seawallTex() {
  return canvasTex(512, 512, (g, w, h) => {
    noiseFill(g, w, h, [188, 194, 190], 22, 7);
    const rows = 8;
    const cols = 6;
    g.strokeStyle = 'rgba(90,100,98,0.55)';
    g.lineWidth = 3;
    for (let r = 0; r <= rows; r++) {
      const y = (r / rows) * h;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (w / cols / 2);
      for (let c = 0; c <= cols; c++) {
        const x = off + (c / cols) * w;
        g.beginPath();
        g.moveTo(x, (r / rows) * h);
        g.lineTo(x, ((r + 1) / rows) * h);
        g.stroke();
      }
    }
    const tides = [0.28, 0.46, 0.63, 0.78];
    tides.forEach((t, i) => {
      g.fillStyle = `rgba(70,110,108,${0.12 + i * 0.05})`;
      g.fillRect(0, t * h, w, 10 + i * 3);
    });
    g.fillStyle = 'rgba(90,70,50,0.12)';
    g.fillRect(0, h * 0.82, w, h * 0.18);
  });
}

export function warnStripeTex() {
  return canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#e8c03a';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#1a1a1a';
    for (let x = -h; x < w + h; x += 28) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 14, 0);
      g.lineTo(x + 14 - h, h);
      g.lineTo(x - h, h);
      g.fill();
    }
    g.globalAlpha = 0.25;
    noiseFill(g, w, h, [200, 180, 80], 40, 3);
    g.globalAlpha = 1;
  }, { wrap: THREE.RepeatWrapping });
}

export function hullTex() {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#f3f5f1';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#dfe6e4';
    g.fillRect(0, h * 0.62, w, h * 0.38);
    g.strokeStyle = 'rgba(80,90,90,0.25)';
    for (let y = 20; y < h; y += 18) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
    for (let i = 0; i < 22; i++) {
      g.fillStyle = `rgba(150,90,55,${0.18 + hash(i) * 0.25})`;
      g.beginPath();
      g.ellipse(hash(i + 1) * w, hash(i + 8) * h, 8 + hash(i) * 22, 4 + hash(i + 2) * 10, 0, 0, Math.PI * 2);
      g.fill();
    }
  });
}

export function woodTex() {
  return canvasTex(256, 256, (g, w, h) => {
    noiseFill(g, w, h, [176, 138, 96], 24, 11);
    g.strokeStyle = 'rgba(90,60,30,0.28)';
    for (let y = 0; y < h; y += 7) {
      g.beginPath();
      g.moveTo(0, y + hash(y) * 2);
      g.bezierCurveTo(w * 0.3, y + 3, w * 0.7, y - 2, w, y + 1);
      g.stroke();
    }
  });
}

export function ropeTex() {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#c45a3a';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(90,30,20,0.45)';
    for (let i = 0; i < 16; i++) {
      g.beginPath();
      g.moveTo(0, i * 8);
      g.lineTo(w, i * 8 + 10);
      g.stroke();
    }
  });
}

export function waterCausticTex() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,240,190,0.55)';
    g.lineWidth = 2;
    for (let i = 0; i < 40; i++) {
      g.beginPath();
      const x = hash(i) * w;
      const y = hash(i + 3) * h;
      g.ellipse(x, y, 10 + hash(i) * 18, 4 + hash(i + 1) * 8, hash(i) * 3, 0, Math.PI * 2);
      g.stroke();
    }
  });
}

export function signTex(lines, bg = '#d8c8a0', fg = '#3a3328') {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#6a5a40';
    g.lineWidth = 10;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    lines.forEach((line, i) => {
      g.font = `${line.size || 48}px ${FONT}`;
      g.fillText(line.text, w / 2, h * ((i + 1) / (lines.length + 1)));
    });
    g.globalAlpha = 0.18;
    noiseFill(g, w, h, [180, 160, 120], 30, 5);
  }, { wrap: THREE.ClampToEdgeWrapping });
}

export function chalkboardTex() {
  return canvasTex(512, 384, (g, w, h) => {
    g.fillStyle = '#2d4a3a';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c9b48a';
    g.lineWidth = 14;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#e8f0d8';
    g.font = `36px ${FONT}`;
    g.textAlign = 'left';
    g.fillText('本日の競り', 36, 64);
    g.font = `28px ${FONT}`;
    const rows = ['アジ    480円', 'サバ    320円', 'イカ    760円', 'タイ   1280円', 'タコ    540円'];
    rows.forEach((r, i) => g.fillText(r, 48, 120 + i * 46));
  }, { wrap: THREE.ClampToEdgeWrapping });
}

export function timetableTex() {
  return canvasTex(384, 512, (g, w, h) => {
    g.fillStyle = '#efe6cf';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#4a4034';
    g.font = `32px ${FONT}`;
    g.textAlign = 'center';
    g.fillText('連絡船 時刻表', w / 2, 48);
    g.font = `22px ${FONT}`;
    g.textAlign = 'left';
    const rows = ['06:40  本島', '08:15  離れ島', '10:05  本島', '13:20  離れ島', '16:10  本島', '18:00  最終'];
    rows.forEach((r, i) => g.fillText(r, 48, 110 + i * 52));
    g.globalAlpha = 0.2;
    g.fillStyle = '#a09070';
    g.fillRect(0, 0, w, h);
  }, { wrap: THREE.ClampToEdgeWrapping });
}

export function chartTex() {
  return canvasTex(256, 192, (g, w, h) => {
    g.fillStyle = '#d9e4d0';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#4a7a88';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(20, 140);
    g.quadraticCurveTo(80, 40, 160, 90);
    g.quadraticCurveTo(210, 120, 240, 50);
    g.stroke();
    g.fillStyle = '#c45a3a';
    g.beginPath();
    g.arc(120, 88, 5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#334';
    g.font = `16px ${FONT}`;
    g.fillText('海図 陽雨沖', 12, 24);
  }, { wrap: THREE.ClampToEdgeWrapping });
}

export function tideTex() {
  return canvasTex(192, 256, (g, w, h) => {
    g.fillStyle = '#f2ead4';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#334044';
    g.font = `20px ${FONT}`;
    g.fillText('潮汐表', 16, 28);
    g.font = `16px ${FONT}`;
    ['満潮 05:12', '干潮 11:40', '満潮 17:55', '干潮 23:18'].forEach((t, i) => g.fillText(t, 16, 64 + i * 36));
  }, { wrap: THREE.ClampToEdgeWrapping });
}

export function radarTex() {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#06241c';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#3dff9a';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(64, 64, 50, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(64, 64, 28, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#7dffb0';
    g.beginPath();
    g.arc(86, 48, 3, 0, Math.PI * 2);
    g.arc(50, 78, 2.5, 0, Math.PI * 2);
    g.fill();
  }, { wrap: THREE.ClampToEdgeWrapping });
}

export function fishfinderTex() {
  return canvasTex(128, 96, (g, w, h) => {
    g.fillStyle = '#041820';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#1a6a88';
    g.fillRect(0, 50, w, 46);
    g.fillStyle = '#f0d070';
    for (let i = 0; i < 8; i++) g.fillRect(10 + i * 14, 58 + hash(i) * 20, 6, 4);
    g.fillStyle = '#8fe';
    g.font = '12px sans-serif';
    g.fillText('18.4m', 8, 16);
  }, { wrap: THREE.ClampToEdgeWrapping });
}

export function photoTex() {
  return canvasTex(96, 72, (g, w, h) => {
    g.fillStyle = '#cfe8ea';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#4a90a0';
    g.fillRect(0, 40, w, 32);
    g.fillStyle = '#e8d8a0';
    g.beginPath();
    g.ellipse(48, 38, 22, 10, 0, 0, Math.PI * 2);
    g.fill();
  }, { wrap: THREE.ClampToEdgeWrapping });
}

export function charmTex() {
  return canvasTex(64, 96, (g, w, h) => {
    g.fillStyle = '#f2efe4';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#c43a3a';
    g.fillRect(8, 8, w - 16, 18);
    g.fillStyle = '#333';
    g.font = `16px ${FONT}`;
    g.textAlign = 'center';
    g.fillText('大漁', w / 2, 52);
    g.fillText('安全', w / 2, 74);
  }, { wrap: THREE.ClampToEdgeWrapping });
}

export function vendingTex() {
  return canvasTex(256, 384, (g, w, h) => {
    g.fillStyle = '#d84a4a';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#f4efe4';
    g.fillRect(16, 16, w - 32, 70);
    g.fillStyle = '#c43a3a';
    g.font = `28px ${FONT}`;
    g.textAlign = 'center';
    g.fillText('つめたい', w / 2, 60);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        g.fillStyle = ['#f0d060', '#70b0e0', '#80c070'][(r + c) % 3];
        g.fillRect(28 + c * 70, 110 + r * 70, 52, 52);
      }
    }
  }, { wrap: THREE.ClampToEdgeWrapping });
}

export function netTex() {
  return canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = 'rgba(70,80,70,0.85)';
    g.lineWidth = 2;
    for (let i = 0; i <= 16; i++) {
      g.beginPath();
      g.moveTo((i / 16) * w, 0);
      g.lineTo((i / 16) * w, h);
      g.stroke();
      g.beginPath();
      g.moveTo(0, (i / 16) * h);
      g.lineTo(w, (i / 16) * h);
      g.stroke();
    }
  }, { wrap: THREE.RepeatWrapping });
}

export function umbrellaTex() {
  return canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(210,230,235,0.35)';
    g.beginPath();
    g.arc(128, 128, 120, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(80,100,110,0.45)';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.beginPath();
      g.moveTo(128, 128);
      g.lineTo(128 + Math.cos(a) * 120, 128 + Math.sin(a) * 120);
      g.stroke();
    }
    g.fillStyle = 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 30; i++) {
      g.beginPath();
      g.arc(hash(i) * w, hash(i + 4) * h, 1.5 + hash(i) * 2, 0, Math.PI * 2);
      g.fill();
    }
  }, { wrap: THREE.ClampToEdgeWrapping });
}

export function tileRoofTex() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#6a5850';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(40,30,28,0.45)';
    for (let y = 0; y < h; y += 16) {
      for (let x = 0; x < w; x += 18) {
        g.strokeRect(x + ((y / 16) % 2) * 9, y, 18, 16);
      }
    }
  });
}

export function buoyTex(num) {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#e8e0c8';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#c45a3a';
    g.fillRect(0, 0, w, 28);
    g.fillStyle = '#333';
    g.font = `48px ${FONT}`;
    g.textAlign = 'center';
    g.fillText(String(num), w / 2, 86);
  }, { wrap: THREE.ClampToEdgeWrapping });
}

export function puddleReflectHint() {
  return canvasTex(256, 256, (g, w, h) => {
    const grd = g.createRadialGradient(128, 128, 10, 128, 128, 120);
    grd.addColorStop(0, 'rgba(180,220,220,0.55)');
    grd.addColorStop(1, 'rgba(80,120,120,0.05)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  }, { wrap: THREE.ClampToEdgeWrapping });
}
