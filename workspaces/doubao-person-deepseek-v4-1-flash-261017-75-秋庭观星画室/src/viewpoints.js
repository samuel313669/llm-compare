/* 观景点定义：每个观景点有各自的环绕中心、初始镜头以及旋转/缩放范围限制 */
export const VIEWPOINTS = [
  {
    id: 'panorama', name: '全景',
    pos: [17.6, 15.6, 27.8], target: [0.2, 2.4, 0.8], fov: 36,
    minD: 14, maxD: 80, minPolar: 0.25, maxPolar: 1.48,
  },
  {
    id: 'section', name: '底座剖面',
    pos: [4.4, 1.2, 19.8], target: [0.4, -0.85, 11.9], fov: 36,
    minD: 4.5, maxD: 22, minPolar: 0.9, maxPolar: 1.6, az: [-0.6, 0.9],
  },
  {
    id: 'torii', name: '鸟居与参道',
    pos: [9.6, 2.5, 15.4], target: [8.0, 2.55, 5.2], fov: 40,
    minD: 4, maxD: 26, minPolar: 0.45, maxPolar: 1.55, az: [-0.45, 0.7],
  },
  {
    id: 'chozuya', name: '手水舍',
    pos: [0.4, 5.0, -1.4], target: [2.65, 3.7, -5.7], fov: 40,
    minD: 2.5, maxD: 10, minPolar: 0.55, maxPolar: 1.5, az: [-1.05, 0.35],
  },
  {
    id: 'shrine', name: '社殿',
    pos: [8.0, 5.2, -1.6], target: [8.0, 4.1, -8.9], fov: 38,
    minD: 3.5, maxD: 18, minPolar: 0.45, maxPolar: 1.5, az: [-0.75, 0.75],
  },
  {
    id: 'inari', name: '稻荷小祠',
    pos: [7.4, 4.5, -5.6], target: [10.5, 3.4, -10.3], fov: 40,
    minD: 2.5, maxD: 12, minPolar: 0.5, maxPolar: 1.5, az: [-1.05, 0.15],
  },
  {
    id: 'ginkgo', name: '御神木与红毡长凳',
    pos: [3.8, 3.2, 5.4], target: [-1.6, 4.1, -4.2], fov: 36,
    minD: 5, maxD: 34, minPolar: 0.45, maxPolar: 1.5, az: [-0.4, 1.25],
  },
  {
    id: 'brook', name: '溪、小桥与枯山水',
    pos: [-2.4, 4.4, 11.8], target: [-1.0, 0.2, 3.8], fov: 42,
    minD: 4, maxD: 22, minPolar: 0.45, maxPolar: 1.52, az: [-0.75, 0.65],
  },
  {
    id: 'gate', name: '庭门、盆景架与菊花台',
    pos: [-3.8, 2.9, 15.9], target: [-8.0, 1.2, 6.6], fov: 40,
    minD: 5, maxD: 24, minPolar: 0.5, maxPolar: 1.52, az: [-0.15, 1.0],
  },
  {
    id: 'pond', name: '甜点水池',
    pos: [3.2, 3.5, 15.0], target: [0.4, 0.1, 9.6], fov: 40,
    minD: 2.5, maxD: 18, minPolar: 0.35, maxPolar: 1.5, az: [-0.8, 0.8],
  },
  {
    id: 'veranda', name: '檐廊与花摊',
    pos: [-6.4, 2.5, 5.8], target: [-8.2, 1.35, 0.6], fov: 40,
    minD: 2.4, maxD: 14, minPolar: 0.6, maxPolar: 1.5, az: [-0.55, 0.95],
  },
  {
    id: 'atelier', name: '画室全貌',
    pos: [3.0, 8.8, 7.6], target: [-7.0, 2.6, -4.6], fov: 38,
    minD: 7, maxD: 34, minPolar: 0.35, maxPolar: 1.48, az: [-0.25, 1.0],
  },
  {
    id: 'starglobe', name: '观星球',
    pos: [-3.2, 3.15, 0.4], target: [-7.2, 2.55, -5.0], fov: 42,
    minD: 3.2, maxD: 7.4, minPolar: 1.05, maxPolar: 1.56, az: [0.28, 1.02],
  },
  {
    id: 'artCorner', name: '画画的角落与茶席',
    pos: [-7.0, 3.05, 3.6], target: [-7.4, 1.55, -2.4], fov: 50,
    minD: 2.8, maxD: 7.6, minPolar: 0.95, maxPolar: 1.5, az: [-0.55, 0.55],
  },
  {
    id: 'studyCorner', name: '观星与读书的角落',
    pos: [-5.2, 3.15, -1.2], target: [-9.2, 1.95, -7.5], fov: 48,
    minD: 3.2, maxD: 8.4, minPolar: 1.0, maxPolar: 1.52, az: [0.2, 0.95],
  },
  {
    id: 'doorView', name: '从拉门内向外望',
    pos: [-7.1, 2.55, -2.6], target: [3.0, 1.25, 10.2], fov: 44,
    minD: 10, maxD: 24, minPolar: 1.25, maxPolar: 1.58, az: [-2.75, -2.2],
  },
];

export function viewpointById(id) {
  return VIEWPOINTS.find((v) => v.id === id) || null;
}