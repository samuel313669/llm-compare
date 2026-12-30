/* 内置 tour 镜头组（阶段 4 实现） */
export const TOUR_DURATION = 90;

export function applyTourAt(t, camera, target) {
  camera.position.set(17.6, 15.6, 27.8);
  target.set(0.2, 2.4, 0.8);
  camera.lookAt(target);
  return 36;
}