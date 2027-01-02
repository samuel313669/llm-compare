/**
 * @typedef {{ id: string, name: string, short: string, vertices: {x:number,y:number}[], wallMaterials: string[], source: {x:number,y:number}, listener: {x:number,y:number}, roomExtentM: number }} RoomPreset
 */

function wallMats(n, id) {
  return Array.from({ length: n }, () => id);
}

/** @type {RoomPreset[]} */
export const ROOM_PRESETS = [
  {
    id: 'warehouse',
    name: '矩形混凝土裸墙仓库',
    short: '混凝土仓库',
    roomExtentM: 28,
    vertices: [
      { x: 80, y: 60 },
      { x: 520, y: 60 },
      { x: 520, y: 340 },
      { x: 80, y: 340 },
    ],
    wallMaterials: wallMats(4, 'concrete'),
    source: { x: 160, y: 200 },
    listener: { x: 420, y: 220 },
  },
  {
    id: 'shoebox-hall',
    name: '专业扇形音乐厅',
    short: '扇形音乐厅',
    roomExtentM: 26,
    vertices: [
      { x: 100, y: 320 },
      { x: 120, y: 80 },
      { x: 300, y: 40 },
      { x: 480, y: 80 },
      { x: 500, y: 320 },
      { x: 300, y: 360 },
    ],
    wallMaterials: ['wood', 'wood', 'velvet', 'wood', 'velvet', 'wood'],
    source: { x: 300, y: 120 },
    listener: { x: 300, y: 280 },
  },
  {
    id: 'dome',
    name: '圆形穹顶回音壁',
    short: '圆形回音壁',
    roomExtentM: 22,
    vertices: (() => {
      const cx = 300;
      const cy = 200;
      const r = 180;
      const n = 32;
      const verts = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        verts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
      }
      return verts;
    })(),
    wallMaterials: wallMats(32, 'concrete'),
    source: { x: 300, y: 200 },
    listener: { x: 300, y: 120 },
  },
  {
    id: 'studio',
    name: '吸音棉专业录音棚',
    short: '吸音录音棚',
    roomExtentM: 12,
    vertices: [
      { x: 140, y: 100 },
      { x: 460, y: 100 },
      { x: 460, y: 300 },
      { x: 140, y: 300 },
    ],
    wallMaterials: wallMats(4, 'foam'),
    source: { x: 220, y: 200 },
    listener: { x: 380, y: 200 },
  },
];

/**
 * @param {string} id
 */
export function getPreset(id) {
  const p = ROOM_PRESETS.find((x) => x.id === id);
  return p ?? ROOM_PRESETS[0];
}

/**
 * Deep copy preset into editable room state.
 * @param {string} id
 */
export function clonePresetRoom(id) {
  const p = getPreset(id);
  return {
    presetId: p.id,
    vertices: p.vertices.map((v) => ({ ...v })),
    wallMaterials: [...p.wallMaterials],
    source: { ...p.source },
    listener: { ...p.listener },
    roomExtentM: p.roomExtentM,
  };
}