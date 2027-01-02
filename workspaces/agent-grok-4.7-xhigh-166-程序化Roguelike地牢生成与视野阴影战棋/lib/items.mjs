export const WEAPONS = {
  sword: { id: "sword", name: "铁剑", dmg: 4, knockback: 0, fire: false, desc: "可靠的近战兵刃" },
  hammer: { id: "hammer", name: "击退锤", dmg: 5, knockback: 2, fire: false, desc: "重击可将敌人撞向墙体或尖刺" },
  flame: { id: "flame", name: "火焰短刃", dmg: 4, knockback: 0, fire: true, desc: "点燃油污与木桶" },
};

export const CONSUMABLES = {
  potion: { id: "potion", name: "治疗药水", hotkey: "1", desc: "恢复 10 点生命" },
  firebomb: { id: "firebomb", name: "燃烧瓶", hotkey: "2", desc: "投向目标格并点燃油污" },
  oilflask: { id: "oilflask", name: "油壶", hotkey: "3", desc: "在脚下泼洒油污" },
  poison: { id: "poison", name: "毒气瓶", hotkey: "4", desc: "生成扩散毒云" },
  reveal: { id: "reveal", name: "显形卷轴", hotkey: "5", desc: "揭示本层地形轮廓" },
  blink: { id: "blink", name: "闪烁卷轴", hotkey: "6", desc: "随机闪现至附近空地" },
};

export const HOTBAR_ORDER = ["potion", "firebomb", "oilflask", "poison", "reveal", "blink"];

export function startingHotbar() {
  return ["potion", "firebomb", "oilflask", "poison", "reveal", "blink"];
}

export function lootForFloor(rng, floor) {
  const table = ["potion", "firebomb", "oilflask", "poison"];
  if (floor >= 2) table.push("reveal", "hammer");
  if (floor >= 3) table.push("blink", "flame");
  if (floor >= 4) table.push("flame", "hammer", "potion");
  return rng.pick(table);
}

export function weaponById(id) {
  return WEAPONS[id] || WEAPONS.sword;
}
