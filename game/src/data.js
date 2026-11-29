// ---- data.js
// Game data: the kami and their boons, foes, biomes, rewards, the Shrine's upgrades.
const KAMI = {
  raijin: { name: 'Raijin', title: 'Kami of Thunder', color: '#f0b23a', light: [1, 0.8, 0.3] },
  fujin: { name: 'Fujin', title: 'Kami of Wind', color: '#7fe0e8', light: [0.5, 0.95, 1] },
  amaterasu: { name: 'Amaterasu', title: 'Kami of the Sun', color: '#ff9a7a', light: [1, 0.55, 0.3] },
  tsukuyomi: { name: 'Tsukuyomi', title: 'Kami of the Moon', color: '#b99cf0', light: [0.7, 0.55, 1] },
  susanoo: { name: 'Susanoo', title: 'Kami of Storm Seas', color: '#36a9c4', light: [0.3, 0.6, 1] },
  inari: { name: 'Inari', title: 'Kami of the Fox', color: '#ec5a4c', light: [1, 0.35, 0.3] },
  hachiman: { name: 'Hachiman', title: 'Kami of War and the Bow', color: '#e8d39a', light: [1, 0.9, 0.6] },
  benzaiten: { name: 'Benzaiten', title: 'Goddess of Water and Music', color: '#ff8fc8', light: [1, 0.55, 0.8] },
  uzume: { name: 'Ame-no-Uzume', title: 'Goddess of Dawn and Dance', color: '#9cf06b', light: [0.6, 1, 0.4] }
};
const RARITY = [
  { name: 'Common', mult: 1, color: '#e6e1ec' },
  { name: 'Rare', mult: 1.5, color: '#36a9c4' },
  { name: 'Epic', mult: 2, color: '#b99cf0' },
  { name: 'Heroic', mult: 2.6, color: '#f0b23a' }
];
const SLOT_NAMES = { attack: 'Attack', special: 'Special', cast: 'Cast', dash: 'Dash', passive: 'Blessing' };
// v: base value scaled by rarity and level. txt(v) describes the boon.
const BOONS = [
  // ---- Raijin
  { id: 'r_atk', god: 'raijin', slot: 'attack', name: 'Raiden Edge', base: 10, txt: v => `Your Attack calls a lightning bolt on the foe, dealing ${v} damage.` },
  { id: 'r_spc', god: 'raijin', slot: 'special', name: 'Storm Spiral', base: 20, txt: v => `Your Special unleashes chain lightning that leaps between 4 foes for ${v} damage.` },
  { id: 'r_cst', god: 'raijin', slot: 'cast', name: 'Thunder Seal', base: 25, txt: v => `Your Cast ofuda erupts into a storm of 5 bolts, each dealing ${v}.` },
  { id: 'r_dsh', god: 'raijin', slot: 'dash', name: 'Flash Step', base: 18, txt: v => `Your Dash leaves a lightning strike behind you dealing ${v}.` },
  { id: 'r_pas', god: 'raijin', slot: 'passive', name: 'Static Charge', base: 15, txt: v => `Hits Jolt foes. Jolted foes discharge ${v} lightning to nearby foes when struck.` },
  // ---- Fujin
  { id: 'f_atk', god: 'fujin', slot: 'attack', name: 'Gale Cut', base: 9, txt: v => `Your Attack sends a cutting wind blade forward for ${v} damage. Attack speed +10%.` },
  { id: 'f_spc', god: 'fujin', slot: 'special', name: 'Tempest Pull', base: 15, txt: v => `Your Special draws foes in and deals +${v} damage.` },
  { id: 'f_cst', god: 'fujin', slot: 'cast', name: 'Wind Seal', base: 8, txt: v => `Your Cast becomes a whirlwind that drags foes and deals ${v} damage rapidly.` },
  { id: 'f_dsh', god: 'fujin', slot: 'dash', name: 'Tailwind', base: 1, fixed: true, txt: v => `Gain +1 Dash charge. Your Dash blasts nearby foes away.` },
  { id: 'f_pas', god: 'fujin', slot: 'passive', name: 'Swift Feet', base: 12, txt: v => `Move ${v}% faster and Attack ${Math.round(v / 2)}% faster.` },
  // ---- Amaterasu
  { id: 'a_atk', god: 'amaterasu', slot: 'attack', name: 'Solar Edge', base: 4, txt: v => `Your Attack inflicts Burn: ${v} damage per second, stacking up to 5 times.` },
  { id: 'a_spc', god: 'amaterasu', slot: 'special', name: 'Daybreak', base: 40, txt: v => `Your Special deals +${v}% damage and inflicts 3 Burn stacks.` },
  { id: 'a_cst', god: 'amaterasu', slot: 'cast', name: 'Sun Seal', base: 60, txt: v => `Your Cast ofuda bursts into a solar flare dealing ${v} in a wide area.` },
  { id: 'a_dsh', god: 'amaterasu', slot: 'dash', name: 'Radiant Trail', base: 2, txt: v => `Your Dash leaves a trail of sunfire that inflicts ${v} Burn stacks.` },
  { id: 'a_pas', god: 'amaterasu', slot: 'passive', name: 'Divine Warmth', base: 2, fixed: true, txt: v => `Restore ${v} health whenever a foe is slain.` },
  // ---- Tsukuyomi
  { id: 't_atk', god: 'tsukuyomi', slot: 'attack', name: 'Moonlit Edge', base: 12, txt: v => `Your Attack inflicts Weak (foes deal 30% less) and has +${v}% critical chance.` },
  { id: 't_spc', god: 'tsukuyomi', slot: 'special', name: 'Crescent Wave', base: 35, txt: v => `Your Special releases a piercing crescent wave dealing ${v}.` },
  { id: 't_cst', god: 'tsukuyomi', slot: 'cast', name: 'Moon Seal', base: 2, txt: v => `Your Cast roots foes it strikes in place for ${v} seconds.` },
  { id: 't_dsh', god: 'tsukuyomi', slot: 'dash', name: 'Phantom Step', base: 2, txt: v => `Your Dash leaves a moon-shadow decoy that draws foes for ${v} seconds.` },
  { id: 't_pas', god: 'tsukuyomi', slot: 'passive', name: 'Waning Grace', base: 1, fixed: true, txt: v => `The first hit you take in each chamber is turned aside.` },
  // ---- Susanoo
  { id: 's_atk', god: 'susanoo', slot: 'attack', name: 'Tidal Edge', base: 15, txt: v => `Your Attack deals +${v}% damage and Drenches foes, slowing them.` },
  { id: 's_spc', god: 'susanoo', slot: 'special', name: 'Riptide', base: 30, txt: v => `Your Special hurls a wave. Foes knocked into walls or stones take ${v}.` },
  { id: 's_cst', god: 'susanoo', slot: 'cast', name: 'Sea Seal', base: 50, txt: v => `Your Cast bursts into a breaking wave dealing ${v} and knocking foes away.` },
  { id: 's_dsh', god: 'susanoo', slot: 'dash', name: 'Undertow', base: 20, txt: v => `Your Dash deals ${v} to foes you pass through.` },
  { id: 's_pas', god: 'susanoo', slot: 'passive', name: "Storm's Wrath", base: 25, txt: v => `Deal +${v}% damage to Armour and to great foes.` },
  // ---- Inari
  { id: 'i_atk', god: 'inari', slot: 'attack', name: 'Kitsune Edge', base: 12, txt: v => `Your Attack has +${v}% chance to deal triple critical damage.` },
  { id: 'i_spc', god: 'inari', slot: 'special', name: 'Foxfire', base: 12, txt: v => `Your Special summons 2 fox flames that circle you, burning foes for ${v}.` },
  { id: 'i_cst', god: 'inari', slot: 'cast', name: 'Fox Seal', base: 30, txt: v => `You throw 3 ofuda in a spread, each dealing ${v}.` },
  { id: 'i_dsh', god: 'inari', slot: 'dash', name: 'Fox Step', base: 1, fixed: true, txt: v => `Your first Attack after a Dash is a certain critical hit.` },
  { id: 'i_pas', god: 'inari', slot: 'passive', name: 'Prosperity', base: 40, txt: v => `Gain +${v}% mon from all sources. The tanuki sells to you 20% cheaper.` },
  // ---- more blessings, all passive
  { id: 'r_head', god: 'raijin', slot: 'passive', name: 'Thunderhead', base: 22, txt: v => `Every 4 seconds a bolt strikes a random foe for ${v}.` },
  { id: 'r_wrath', god: 'raijin', slot: 'passive', name: "Heaven's Wrath", base: 30, txt: v => `When struck, call down 3 bolts around you, each dealing ${v}.` },
  { id: 'r_charge', god: 'raijin', slot: 'passive', name: 'Charged Steel', base: 30, txt: v => `Deal +${v}% damage to Jolted foes.` },
  { id: 'f_vortex', god: 'fujin', slot: 'passive', name: 'Lingering Gale', base: 6, txt: v => `Your Special leaves a whirlwind behind that deals ${v} damage rapidly.` },
  { id: 'f_evade', god: 'fujin', slot: 'passive', name: 'Drifting Leaf', base: 10, txt: v => `${v}% chance to evade any hit completely.` },
  { id: 'f_far', god: 'fujin', slot: 'passive', name: 'Far Wind', base: 40, txt: v => `Your Cast flies ${v}% faster and further and pierces through foes.` },
  { id: 'a_nova', god: 'amaterasu', slot: 'passive', name: 'Solar Flare', base: 25, txt: v => `Burning foes explode when slain, dealing ${v} around them.` },
  { id: 'a_aura', god: 'amaterasu', slot: 'passive', name: 'Corona', base: 1, txt: v => `Foes close to you catch ${v} Burn stack every second.` },
  { id: 'a_light', god: 'amaterasu', slot: 'passive', name: 'Heavenly Light', base: 30, txt: v => `All healing you receive is increased by ${v}%.` },
  { id: 't_drink', god: 'tsukuyomi', slot: 'passive', name: 'Moon Draught', base: 2, txt: v => `Critical hits restore ${v} health.` },
  { id: 't_wax', god: 'tsukuyomi', slot: 'passive', name: 'Waxing Moon', base: 25, txt: v => `Deal +${v}% damage to Weak foes.` },
  { id: 't_path', god: 'tsukuyomi', slot: 'passive', name: 'Moonlit Path', base: 30, txt: v => `Dash recharges faster, and you deal +${v}% damage for a moment after dashing.` },
  { id: 's_kusa', god: 'susanoo', slot: 'passive', name: 'Kusanagi', base: 30, txt: v => `The third strike of your Attack sends out a tidal shockwave dealing ${v}.` },
  { id: 's_hide', god: 'susanoo', slot: 'passive', name: 'Storm Hide', base: 25, txt: v => `Take ${v}% less damage from projectiles.` },
  { id: 's_mael', god: 'susanoo', slot: 'passive', name: 'Maelstrom', base: 25, txt: v => `Drenched foes take +${v}% damage.` },
  { id: 'i_bounty', god: 'inari', slot: 'passive', name: 'Rice Bounty', base: 20, txt: v => `Gain ${v} mon each time you clear a chamber.` },
  { id: 'i_tails', god: 'inari', slot: 'passive', name: 'Nine Tails', base: 6, txt: v => `+${v}% critical chance on everything you do.` },
  { id: 'i_spirit', god: 'inari', slot: 'passive', name: 'Fox Companion', base: 10, txt: v => `A fox flame circles you always, burning foes for ${v}.` },
  // ---- Hachiman, of war and the bow
  { id: 'h_atk', god: 'hachiman', slot: 'attack', name: 'War Arrow', base: 14, txt: v => `Every Attack also looses a war arrow at the nearest foe for ${v} damage.` },
  { id: 'h_spc', god: 'hachiman', slot: 'special', name: 'Shield of Yawata', base: 15, txt: v => `Your Special raises a shield that absorbs ${v} damage for 4 seconds.` },
  { id: 'h_cst', god: 'hachiman', slot: 'cast', name: 'War Banner', base: 30, txt: v => `Your Cast plants a war banner. Near it you deal +${v}% damage for 6 seconds.` },
  { id: 'h_dsh', god: 'hachiman', slot: 'dash', name: 'Armoured Charge', base: 40, txt: v => `After a Dash you take ${v}% less damage for 1.5 seconds.` },
  { id: 'h_pas', god: 'hachiman', slot: 'passive', name: 'Unbroken', base: 20, txt: v => `Gain +${v} max health at once.` },
  { id: 'h_vet', god: 'hachiman', slot: 'passive', name: 'Veteran', base: 25, txt: v => `Deal +${v}% damage to ranked foes and great foes.` },
  { id: 'h_guard', god: 'hachiman', slot: 'passive', name: 'Iron Guard', base: 8, fixed: true, txt: v => `Every ${v} seconds, a guard forms that blocks the next hit entirely.` },
  // ---- Benzaiten, of water, music and fortune
  { id: 'b_atk', god: 'benzaiten', slot: 'attack', name: 'Biwa Strike', base: 10, txt: v => `Your Attack makes foes resonate: a moment later the note rings out for ${v} more damage.` },
  { id: 'b_spc', god: 'benzaiten', slot: 'special', name: 'Flood Hymn', base: 30, txt: v => `Your Special sends out a ring of water that deals ${v} and Drenches every foe around you.` },
  { id: 'b_cst', god: 'benzaiten', slot: 'cast', name: 'Spring Seal', base: 2, txt: v => `Your Cast leaves a sacred pool for 5 seconds: it Drenches foes and heals you ${v} per second while you stand in it.` },
  { id: 'b_dsh', god: 'benzaiten', slot: 'dash', name: 'Flowing Step', base: 12, txt: v => `Your Dash leaves a running stream that deals ${v} and Drenches foes.` },
  { id: 'b_pas', god: 'benzaiten', slot: 'passive', name: 'Song of Fortune', base: 20, txt: v => `Gain +${v}% spirit and mon.` },
  { id: 'b_echo', god: 'benzaiten', slot: 'passive', name: 'Echo', base: 12, txt: v => `${v}% chance for any hit to echo, striking again for half.` },
  { id: 'b_tide', god: 'benzaiten', slot: 'passive', name: 'Tidecaller', base: 6, txt: v => `Drenched foes take ${v} damage every second.` },
  // ---- Ame-no-Uzume, who danced the sun out of her cave
  { id: 'u_atk', god: 'uzume', slot: 'attack', name: 'Dancing Blade', base: 6, txt: v => `Hits in quick succession build Rhythm, up to 5. Each stack gives your Attack +${v}% damage.` },
  { id: 'u_spc', god: 'uzume', slot: 'special', name: 'Laughter', base: 1.2, txt: v => `Foes struck by your Special are helpless with laughter for ${v} seconds.` },
  { id: 'u_cst', god: 'uzume', slot: 'cast', name: 'Mirror of Dawn', base: 2, txt: v => `Your Cast ofuda flashes from foe to foe, striking ${v} more.` },
  { id: 'u_dsh', god: 'uzume', slot: 'dash', name: 'Leaping Dance', base: 25, txt: v => `Your Dash carries ${v}% further and leaves petals that daze foes for a moment.` },
  { id: 'u_pas', god: 'uzume', slot: 'passive', name: 'Merriment', base: 1, fixed: true, txt: v => `Slaying a foe refills a Dash charge.` },
  { id: 'u_grace', god: 'uzume', slot: 'passive', name: 'Grace', base: 20, txt: v => `After 4 seconds without being hit, deal +${v}% damage.` },
  { id: 'u_fest', god: 'uzume', slot: 'passive', name: 'Festival', base: 15, txt: v => `Slain foes burst into festival paper, dealing ${v} to foes around them.` }
];
const DUOS = [
  { id: 'd_rf', gods: ['raijin', 'fujin'], name: 'Typhoon Eye', base: 12, txt: v => `Wind blades and whirlwinds call down lightning for ${v} on every foe they touch.` },
  { id: 'd_at', gods: ['amaterasu', 'tsukuyomi'], name: 'Eclipse', base: 50, txt: v => `Burning foes take +${v}% critical damage, and Weak foes Burn twice as fast.` },
  { id: 'd_si', gods: ['susanoo', 'inari'], name: 'Foxfire Tide', base: 25, txt: v => `Drenched foes have +${v}% chance to be struck critically.` },
  { id: 'd_hr', gods: ['hachiman', 'raijin'], name: 'Thunder Arrows', base: 15, txt: v => `War arrows and bow arrows call down a bolt for ${v} where they strike.` },
  { id: 'd_bs', gods: ['benzaiten', 'susanoo'], name: 'Ocean Hymn', base: 50, txt: v => `Echoes and resonating notes Drench foes and deal +${v}% damage.` },
  { id: 'd_ua', gods: ['uzume', 'amaterasu'], name: 'Dawn Festival', base: 1, fixed: true, txt: v => `Every Rhythm stack also sets the foe Burning, and Festival bursts spread flame.` }
];
const BOON_BY_ID = Object.fromEntries(BOONS.concat(DUOS).map(b => [b.id, b]));
function boonValue(b) {
  const def = BOON_BY_ID[b.id];
  if (def.fixed) return def.base;
  return Math.round(def.base * RARITY[b.rarity].mult * (1 + (b.level - 1) * 0.35));
}

// the swordsmith's whetstone: enchantments to the blade, one chosen from three
const WHETS = [
  { id: 'w_dmg', name: 'Folded Steel', txt: 'Attack and Special deal +25% damage.' },
  { id: 'w_spd', name: 'Light Grip', txt: 'Attack 20% faster.' },
  { id: 'w_third', name: 'Full Moon Sweep', txt: 'The third strike of your Attack sweeps all around you.' },
  { id: 'w_dstr', name: 'Iaijutsu', txt: 'Dash-Strikes deal double damage.' },
  { id: 'w_spc', name: 'Wide Arc', txt: 'Your Special reaches 40% further.' },
  { id: 'w_cast', name: 'Second Seal', txt: 'Hold +1 Cast charge.' },
  { id: 'w_crit', name: 'Keen Edge', txt: '+8% critical chance on everything.' },
  { id: 'w_hp', name: 'Iron Sash', txt: '+30 max health.' }
];

// foes: hp, armour, speed, damage, attack range, reward weight
const FOES = {
  gaki: { model: 'gaki', hp: 40, speed: 3.6, dmg: 6, r: 0.4, mass: 0.6, h: 1.1 },
  wisp: { model: 'wisp', hp: 32, speed: 2.4, dmg: 8, r: 0.38, mass: 0.4, h: 1.3, fly: true },
  oni: { model: 'oni', hp: 170, armor: 0, speed: 2.3, dmg: 16, r: 0.75, mass: 3, h: 2.6 },
  kappa: { model: 'kappa', hp: 75, speed: 3.0, dmg: 11, r: 0.45, mass: 1, h: 1.3 },
  yurei: { model: 'yurei', hp: 80, speed: 2.0, dmg: 9, r: 0.45, mass: 0.8, h: 1.9, fly: true },
  skel: { model: 'skel', hp: 90, armor: 60, speed: 2.8, dmg: 13, r: 0.45, mass: 1.2, h: 1.9 },
  tengu: { model: 'tengu', hp: 55, speed: 4.2, dmg: 11, r: 0.42, mass: 0.7, h: 1.8, fly: true },
  rokuro: { model: 'rokuro', hp: 85, speed: 2.2, dmg: 12, r: 0.42, mass: 1, h: 1.9 },
  jorogumo: { model: 'jorogumo', hp: 150, armor: 30, speed: 2.4, dmg: 12, r: 0.8, mass: 2.2, h: 1.7 },
  kasa: { model: 'kasa', hp: 45, speed: 4.2, dmg: 9, r: 0.5, mass: 0.6, h: 1.4 },
  nurikabe: { model: 'nurikabe', hp: 230, speed: 1.4, dmg: 16, r: 0.95, mass: 5, h: 2.4, front: true },
  nureonna: { model: 'nureonna', hp: 95, speed: 2.6, dmg: 11, r: 0.6, mass: 1.4, h: 1.8 },
  onibi: { model: 'onibi', hp: 35, speed: 3.3, dmg: 18, r: 0.4, mass: 0.5, h: 1.3, fly: true },
  ittan: { model: 'ittan_head', hp: 50, speed: 5, dmg: 6, r: 0.45, mass: 0.4, h: 1.2, fly: true }
};
// a biome: floor tiles, cliff, props, foes and their first chamber, boss, ambient light
const BIOMES = [
  {
    name: 'The Hollow of Yomi', jp: '黄泉の洞', tile: 'tile_a', cliff: 'cliff_a', amb: [0.6, 0.66, 1.05],
    props: ['toro', 'soulpost', 'soulpost', 'grave', 'pillar', 'boulder', 'jizo', 'tree'], edge: ['soulpost', 'toro'], deco: ['bones', 'lily'],
    foes: [['gaki', 0], ['kasa', 1], ['wisp', 1], ['tengu', 2], ['oni', 2]], boss: 'gasha', bossName: 'GASHADOKURO', bossTitle: 'The Starving Bones',
    mist: [47, 35, 22], motes: { cols: [44, 25, 26, 37], rise: true }
  },
  {
    name: 'Banks of the Sanzu', jp: '三途の川', tile: 'tile_b', cliff: 'cliff_b', amb: [0.88, 0.62, 0.72],
    props: ['lily', 'lily', 'toro', 'boulder', 'tree', 'jizo', 'soulpost'], water: true, edge: ['toro', 'soulpost'], deco: ['lily', 'lily', 'lily', 'bones'],
    foes: [['kappa', 0], ['kasa', 0], ['wisp', 0], ['nureonna', 1], ['onibi', 1], ['tengu', 2], ['oni', 3]], boss: 'orochi', bossName: 'YAMATA NO OROCHI', bossTitle: 'Serpent of Eight Valleys',
    mist: [9, 47, 10], motes: { cols: [12, 13, 42, 14], fall: true }
  },
  {
    name: 'Yomotsu Hirasaka', jp: '黄泉比良坂', tile: 'tile_c', cliff: 'cliff_c', amb: [0.82, 0.7, 0.58],
    props: ['brazier', 'toro', 'pillar', 'boulder', 'grave', 'jizo', 'lily'], edge: ['brazier', 'toro'], deco: ['lily', 'bones'],
    foes: [['skel', 0], ['yurei', 0], ['onibi', 0], ['oni', 0], ['rokuro', 1], ['jorogumo', 1], ['ittan', 2], ['kappa', 1]], boss: 'raijin', bossName: 'IKAZUCHI', bossTitle: 'Thunder in the Dead Queen',
    mist: [15, 9, 16], motes: { cols: [18, 19, 43, 20], rise: true }
  },
  {
    name: "Izanami's Palace", jp: '黄泉の御殿', tile: 'tile_d', cliff: 'cliff_d', amb: [0.8, 0.6, 0.9],
    props: ['redpillar', 'redpillar', 'andon', 'andon', 'brazier', 'jizo'], edge: ['andon', 'brazier'], deco: ['lily', 'bones'],
    foes: [['jorogumo', 0], ['rokuro', 0], ['tengu', 0], ['ittan', 0], ['nureonna', 0], ['onibi', 0], ['skel', 0], ['oni', 1], ['yurei', 0], ['kasa', 0]],
    boss: 'izanami', bossName: 'IZANAMI', bossTitle: 'Queen of the Dead',
    guardian: 'mukade', guardianName: 'OMUKADE', guardianTitle: 'The Thousand-Legged Gatekeeper',
    mist: [47, 9, 35], motes: { cols: [37, 38, 13, 46], rise: true }
  }
];
const PROP_LIGHT = {
  toro: { y: 1.1, r: 5, c: [1, 0.62, 0.3], i: 1.0 },
  soulpost: { y: 1.3, r: 4.5, c: [0.3, 0.85, 1], i: 1.0 },
  brazier: { y: 1.2, r: 5.5, c: [1, 0.5, 0.2], i: 0.9 },
  flantern: { y: 0.4, r: 2.6, c: [1, 0.75, 0.35], i: 0.8 },
  spring: { y: 0.9, r: 6, c: [0.35, 0.95, 1], i: 1.3 },
  andon: { y: 0.8, r: 4.5, c: [1, 0.68, 0.32], i: 1.0 }
};
const CHAMBERS_PER_BIOME = 5; // 4 then the boss

// what a door can promise
const REWARDS = {
  boon: { name: 'Boon', icon: 'orb' },
  peach: { name: 'Peach of Life', model: 'peach', txt: '+25 max health' },
  sake: { name: 'Sacred Sake', model: 'sake', txt: 'Strengthen a boon' },
  mon: { name: 'Mon', model: 'coin', txt: 'Coins for the tanuki' },
  spirit: { name: 'Spirit', model: 'soul', txt: 'Spirit for the Shrine' },
  whet: { name: 'Whetstone', model: 'whet', txt: 'Enchant your blade' },
  shop: { name: 'Tanuki Merchant', model: 'tanuki', txt: 'Spend your mon' },
  spring: { name: 'Healing Spring', model: 'spring', txt: 'Rest and recover' },
  bow: { name: 'Sacred Bow', model: 'yumi', txt: 'Take up the hamayumi. Yours at the shrine from now on' }
};

// the Shrine of Return: permanent upgrades bought with spirit
const SHRINE = [
  { id: 'vit', name: 'Ancestral Vigor', txt: '+5 max health per rank', max: 10, cost: r => 8 + r * 8 + (r >= 5 ? (r - 4) * 10 : 0) },
  { id: 'defy', name: 'Second Breath', txt: 'Rise again once per run, per rank, at half health', max: 3, cost: r => [30, 70, 140][r] },
  { id: 'iron', name: 'Iron Skin', txt: 'Take 5% less damage per rank', max: 4, cost: r => 25 + r * 25 },
  { id: 'blade', name: 'Blade Mastery', txt: '+8% Attack and Special damage per rank', max: 4, cost: r => 20 + r * 20 },
  { id: 'strike', name: 'First Cut', txt: '+15% damage to unwounded foes per rank', max: 3, cost: r => 12 + r * 14 },
  { id: 'dash', name: 'Shadow Step', txt: '+1 Dash charge', max: 1, cost: () => 60 },
  { id: 'brush', name: 'Swift Brush', txt: 'Cast recharges 25% faster per rank', max: 2, cost: r => 30 + r * 30 },
  { id: 'mon', name: 'Inheritance', txt: '+30 mon at the start of each run per rank', max: 4, cost: r => 10 + r * 10 },
  { id: 'lantern', name: 'Spirit Lantern', txt: '+20% spirit gained per rank', max: 3, cost: r => 30 + r * 30 },
  { id: 'favor', name: 'Favor of the Kami', txt: 'Rare and better boons appear more often', max: 3, cost: r => 20 + r * 20 },
  { id: 'reroll', name: 'Fate Ofuda', txt: 'Re-draw a boon offering once per run, per rank', max: 3, cost: r => 40 + r * 40 },
  { id: 'gift', name: "Kami's Attention", txt: 'Begin each run with a boon from a kami', max: 1, cost: () => 90 },
  { id: 'heal', name: 'Mountain Water', txt: 'Heal 5 health on entering each chamber per rank', max: 2, cost: r => 25 + r * 30 },
  { id: 'draw', name: 'Quick Draw', txt: 'Bow: nock the next arrow 0.08s sooner per rank', max: 3, cost: r => 30 + r * 35 },
  { id: 'eye', name: "Hunter's Eye", txt: 'Bow: far shots hit up to 15% harder per rank and the bow finds foes further off', max: 2, cost: r => 40 + r * 45 }
];

