// One source of truth for the workbench, the deployment sheet and live equipment.
export const weapons = [
  {
    name: '全自动皮搋子',
    purpose: '推人',
    note: '近距离把人搋出占领圈，顺手推开路障。',
    ammo: 12,
    delay: 0.168,
    reload: 1.22,
    damage: 37,
    range: 55,
    zoom: 46,
  },
  {
    name: '汽水榴弹炮',
    purpose: '曲射',
    note: '过期汽水越过掩体，落地爆开。',
    ammo: 4,
    delay: 0.66,
    reload: 1.62,
    damage: 80,
    range: 70,
    zoom: 46,
  },
  {
    name: '易拉罐突突机',
    purpose: '中距连发',
    note: '压扁的空罐碰到墙面能弹一次。',
    ammo: 30,
    delay: 0.098,
    reload: 1.55,
    damage: 31,
    range: 115,
    zoom: 40,
  },
  {
    name: '瓶盖喷子',
    purpose: '贴脸散射',
    note: '每发喷出九枚瓶盖，撞飞扎堆的敌人。',
    ammo: 6,
    delay: 0.59,
    reload: 1.82,
    damage: 18,
    range: 27,
    zoom: 53,
  },
  {
    name: '板砖发射器',
    purpose: '远距点名',
    note: '高倍瞄准，砖砸中头一击带走。',
    ammo: 5,
    delay: 1.04,
    reload: 2.14,
    damage: 89,
    range: 221,
    zoom: 17,
  },
  {
    name: '废电池滚筒',
    purpose: '持续压制',
    note: '大容量电池链，持续命中能让载具短路。',
    ammo: 64,
    delay: 0.08,
    reload: 2.69,
    damage: 21,
    range: 88,
    zoom: 47,
  },
] as const
export const primaries = [2, 3, 4, 5] as const
export const backups = [0, 1] as const

// Each primary has a single reversible conversion. Data is shared by the range card and the simulation.
type Gun = {
  name: string
  purpose: string
  note: string
  ammo: number
  delay: number
  reload: number
  damage: number
  range: number
  zoom: number
}
type Mod = { name: string; effect: string; gun: Gun }
export const mods: Partial<Record<number, Mod>> = {
  2: {
    name: '奶粉罐扩容仓',
    effect: '多装 15 发，换弹慢 0.7 秒',
    gun: { ...weapons[2], ammo: 45, reload: 2.25 },
  },
  3: {
    name: '吸尘器长管',
    effect: '弹道收紧，瓶盖 9 枚降至 6 枚',
    gun: { ...weapons[3], range: 42, zoom: 45, note: '每发六枚瓶盖，散布减半，能打到街对面。' },
  },
  4: {
    name: '旧瓷砖切割机',
    effect: '射速翻倍，单发伤害 89 降至 54',
    gun: { ...weapons[4], delay: 0.52, ammo: 8, damage: 54, note: '一砖切两半，砸头照样一击带走。' },
  },
  5: {
    name: '烧焦的变压器',
    effect: '短路只需 4 发，射速慢约三成',
    gun: { ...weapons[5], delay: 0.114, note: '电压不稳，连续四发命中就能让敌车断电。' },
  },
}
export function fitted(kit: Kit, id = kit.primary) {
  return id === kit.primary && kit.mods.includes(id)
}
export function gunFor(kit: Kit, id = kit.primary): Gun {
  return fitted(kit, id) ? mods[id]!.gun : weapons[id]
}

export const tools = {
  rush: { name: '过期咖啡', short: '咖啡', note: '喝完 8 秒内提速，换弹时间减半。', cool: 22 },
  spring: { name: '弹簧床垫', short: '床垫', note: '铺在脚前，踩上去就能翻越掩体。', cool: 16 },
  sofa: { name: '废沙发工事', short: '沙发', note: '落地形成可搬动的掩体，能挡子弹。', cool: 14 },
  tape: { name: '万能胶带', short: '维修', note: '抢修友方载具和设施，也能在西桥缺口补桥。', cool: 7 },
  rocket: { name: '煤气罐火箭', short: '火箭', note: '直射反载具，命中两发能拆掉西桥。', cool: 8 },
  mine: { name: '电饭煲地雷', short: '地雷', note: '敌车靠近就炸，埋好后还能搬家。', cool: 17 },
  fridge: { name: '爱心剩饭冰箱', short: '补给', note: '给附近友军回血，补满弹匣并加速装备恢复。', cool: 23 },
  revive: { name: '汽车搭电夹', short: '救人', note: '拉起 15 米内刚倒下的队友，退还一点兵力。', cool: 5 },
  camera: { name: '小区监控', short: '监控', note: '标记视野内 36 米的敌兵和载具，能装到车上。', cool: 21 },
  beacon: { name: '报废打卡机', short: '复活点', note: '增设前线出生点。把它带上车，一起跑。', cool: 28 },
  emp: { name: '万能遥控器', short: '断电', note: '瞄准敌车或飞行器，强制断电 7 秒。', cool: 16 },
  bag: { name: '厨余手雷', short: '厨余', note: '投出扎口黑袋，落地炸飞一圈人。', cool: 12 },
  smoke: { name: '漏气灭火器', short: '烟幕', note: '铺开 10 秒白雾，遮断视野和侦察。', cool: 16 },
} as const
export type Tool = keyof typeof tools
export const throws = ['bag', 'smoke'] as const
export const crews = [
  {
    title: '突击',
    nick: '暴力清运',
    trait: '占点更快',
    duty: '冲点',
    special: 'rush',
    extras: ['spring', 'sofa'],
    weapon: 2,
    side: 0,
    grenade: 'bag',
  },
  {
    title: '工程',
    nick: '拆车师傅',
    trait: '对载具伤害提高',
    duty: '反载具',
    special: 'tape',
    extras: ['rocket', 'mine'],
    weapon: 3,
    side: 0,
    grenade: 'bag',
  },
  {
    title: '支援',
    nick: '废品回收',
    trait: '能看见倒下的队友',
    duty: '救援',
    special: 'fridge',
    extras: ['revive', 'sofa'],
    weapon: 5,
    side: 1,
    grenade: 'smoke',
  },
  {
    title: '侦察',
    nick: '查水表',
    trait: '瞄准自动标记敌人',
    duty: '侦察',
    special: 'camera',
    extras: ['beacon', 'emp'],
    weapon: 4,
    side: 0,
    grenade: 'smoke',
  },
] as const
export type Kit = {
  role: number
  primary: number
  backup: number
  extra: Tool
  grenade: Tool
  mods: number[]
}
export type Choices = { role: number; sets: Kit[] }
export const preset = (role: number): Kit => {
  const c = crews[role]
  return { role, primary: c.weapon, backup: c.side, extra: c.extras[0], grenade: c.grenade, mods: [] }
}
export function restoreChoices(raw: string | null): Choices {
  const choices = { role: 0, sets: crews.map((_, i) => preset(i)) }
  try {
    const stored = JSON.parse(raw ?? 'null') as Choices | null
    if (!stored || !Array.isArray(stored.sets)) return choices
    if (Number.isInteger(stored.role) && crews[stored.role]) choices.role = stored.role
    for (const kit of choices.sets) {
      const saved = stored.sets[kit.role]
      if (!saved) continue
      if (Array.isArray(saved.mods)) kit.mods = primaries.filter((id) => saved.mods.includes(id))
      if (primaries.some((id) => id === saved.primary)) kit.primary = saved.primary
      if (backups.some((id) => id === saved.backup)) kit.backup = saved.backup
      if (crews[kit.role].extras.some((id) => id === saved.extra)) kit.extra = saved.extra
      if (throws.some((id) => id === saved.grenade)) kit.grenade = saved.grenade
    }
  } catch {
    /* Fall back to a usable kit for older or unavailable saves. */
  }
  return choices
}
export function slots(kit: Kit): Tool[] {
  return [crews[kit.role].special, kit.extra, kit.grenade]
}
export function sameKit(a: Kit, b: Kit) {
  return (
    a.role === b.role &&
    a.primary === b.primary &&
    a.backup === b.backup &&
    a.extra === b.extra &&
    a.grenade === b.grenade &&
    fitted(a) === fitted(b)
  )
}
