import * as THREE from "three";

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function makeDieTexture(seed = 1) {
  const w = 1024;
  const h = 1024;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");

  g.fillStyle = "#1a2228";
  g.fillRect(0, 0, w, h);

  const grd = g.createLinearGradient(0, 0, w, h);
  grd.addColorStop(0, "#2a343c");
  grd.addColorStop(0.5, "#1c252c");
  grd.addColorStop(1, "#243038");
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);

  g.strokeStyle = "rgba(201,163,106,0.18)";
  g.lineWidth = 1;
  for (let i = 0; i <= 32; i++) {
    const p = (i / 32) * w;
    g.beginPath();
    g.moveTo(p, 0);
    g.lineTo(p, h);
    g.stroke();
    g.beginPath();
    g.moveTo(0, p);
    g.lineTo(w, p);
    g.stroke();
  }

  const cols = 12;
  const rows = 16;
  const mx = 70;
  const my = 70;
  const cw = (w - mx * 2) / cols;
  const ch = (h - my * 2) / rows;

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const n = hash(seed * 19 + x * 13 + y * 7);
      const px = mx + x * cw + 3;
      const py = my + y * ch + 3;
      g.fillStyle = n > 0.55 ? "#314049" : "#27343c";
      g.fillRect(px, py, cw - 6, ch - 6);
      g.strokeStyle = "rgba(79,209,197,0.38)";
      g.strokeRect(px + 0.5, py + 0.5, cw - 7, ch - 7);
      g.fillStyle = `rgba(240,215,162,${0.28 + n * 0.35})`;
      g.fillRect(px + 6, py + 6, (cw - 18) * (0.35 + n * 0.5), 3);
      for (let k = 0; k < 4; k++) {
        g.fillStyle = `rgba(201,163,106,${0.12 + hash(n * 10 + k) * 0.2})`;
        g.fillRect(px + 6, py + 14 + k * 6, cw - 20, 1);
      }
    }
  }

  g.fillStyle = "#0e1418";
  g.fillRect(0, h * 0.46, w, h * 0.08);
  g.strokeStyle = "rgba(240,215,162,0.55)";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, h * 0.5);
  g.lineTo(w, h * 0.5);
  g.stroke();

  g.fillStyle = "rgba(79,209,197,0.12)";
  g.fillRect(18, 18, 34, h - 36);
  g.fillRect(w - 52, 18, 34, h - 36);

  g.strokeStyle = "rgba(201,163,106,0.45)";
  g.lineWidth = 3;
  g.strokeRect(10, 10, w - 20, h - 20);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function makeSubstrateTexture() {
  const w = 1024;
  const h = 1024;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  g.fillStyle = "#0c1210";
  g.fillRect(0, 0, w, h);

  g.strokeStyle = "rgba(201,163,106,0.28)";
  g.lineWidth = 1.2;
  for (let i = 0; i < 48; i++) {
    const y = 40 + i * 20;
    g.beginPath();
    g.moveTo(30, y);
    for (let x = 30; x < w - 30; x += 18) {
      const wobble = hash(i * 20 + x) * 8 - 4;
      g.lineTo(x, y + wobble);
    }
    g.stroke();
  }

  g.fillStyle = "rgba(201,163,106,0.55)";
  for (let y = 0; y < 28; y++) {
    for (let x = 0; x < 28; x++) {
      if (hash(x * 31 + y * 17) > 0.22) {
        g.beginPath();
        g.arc(48 + x * 34, 48 + y * 34, 3.2, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function makeInterposerTexture() {
  const w = 1024;
  const h = 1024;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  g.fillStyle = "#1a2226";
  g.fillRect(0, 0, w, h);
  g.strokeStyle = "rgba(110,200,224,0.22)";
  g.lineWidth = 1;
  for (let i = 0; i < 80; i++) {
    const x = 40 + hash(i * 3.1) * (w - 80);
    g.beginPath();
    g.moveTo(x, 20);
    g.lineTo(x + hash(i) * 40 - 20, h - 20);
    g.stroke();
  }
  g.strokeStyle = "rgba(201,163,106,0.35)";
  for (let i = 0; i < 36; i++) {
    const y = 30 + i * 27;
    g.beginPath();
    g.moveTo(24, y);
    g.lineTo(w - 24, y);
    g.stroke();
  }
  g.fillStyle = "rgba(240,215,162,0.4)";
  g.fillRect(w * 0.48, 40, w * 0.04, h - 80);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeEnvTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d");
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, "#1a140c");
  grd.addColorStop(0.45, "#0b1014");
  grd.addColorStop(1, "#050608");
  g.fillStyle = grd;
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = "rgba(240,215,162,0.16)";
  g.beginPath();
  g.ellipse(140, 70, 90, 28, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "rgba(79,209,197,0.1)";
  g.beginPath();
  g.ellipse(380, 90, 70, 22, 0, 0, Math.PI * 2);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeGlyphTexture(text) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 256;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 1024, 256);
  g.fillStyle = "#f0d7a2";
  g.font = "600 92px 'Source Han Serif SC', 'Noto Serif SC', serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 512, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
