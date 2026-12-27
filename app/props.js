// What she can wear. Accessories are real artwork by VTuber artists, saved as public/wear/p-<name>.webp; each hangs on a part of her and follows it.
// on: which anchor; x, y: the picture's own point that sits on the anchor; at: where on the anchor (0,0 = middle of its top edge, 1 = its width); s: picture width compared with the anchor's width; r: turn
const EARS = { on: 'head', x: .5, y: .26, at: [.01, .05], s: .82, r: 0 }, SPECS = { on: 'cheeks', x: .5, y: .5, at: [0, -.1], s: 1.32, r: 0 };
export const PROPS = {
  cat: EARS, catwhite: EARS, catpink: EARS, glasses: SPECS, round: SPECS, heart: SPECS, chain: { ...SPECS, x: .5, y: .25 },
  santa: { on: 'head', x: .42, y: .8, at: [0, .27], s: .98, r: 0 }, bunny: { on: 'head', x: .5, y: .72, at: [0, .24], s: 1.3, r: 0 }, reindeer: { on: 'head', x: .5, y: .64, at: [0, .22], s: .98, r: 0 }, beret: { on: 'head', x: .5, y: .68, at: [0, .24], s: 1.2, r: 0 },
  ribbon: { on: 'head', x: .5, y: .3, at: [.27, .16], s: .34, r: .45 }, halo: { on: 'head', x: .5, y: .5, at: [0, -.05], s: .56, r: 0, h: .38 },
};
// Things she holds out: w = width compared with her head, sip = goes to her mouth now and then, mouth = stays there.
export const HOLD = { boba: { w: .28, sip: 1, straw: 1 }, bear: { w: .28, sip: 1, straw: 1 }, choco: { w: .46, sip: 1 }, mug: { w: .5, sip: 1 }, matcha: { w: .5, sip: 1 }, rose: { w: .5, sip: 1 }, latte: { w: .5, sip: 1 }, tea: { w: .5, sip: 1 }, milk: { w: .5, sip: 1 }, cocoa: { w: .5, sip: 1 }, pudding: { w: .5 }, dragon: { w: .62 }, toast: { w: .22, mouth: 1 } };
// Clothes: her own artwork in other colours, plus what goes with them.
export const OUTFITS = { usual: { n: 'いつもの服', props: [] }, santa: { n: 'サンタ', props: [] }, pajama: { n: 'パジャマ', props: [] }, cafe: { n: 'カフェの制服', props: [] }, navy: { n: 'セーラー風', props: [] }, plaid: { n: '秋のチェック', props: [] }, sakura: { n: '桜色のワンピース', props: [] }, black: { n: '黒いワンピース', props: [] } };
// Which pieces of a model hold what. A girl without a line here keeps her own clothes.
export const PINS = { 'my-model.model3.json': { head: ['ArtMesh81'], cheeks: ['ArtMesh68', 'ArtMesh69'], chest: ['ArtMesh85', 'ArtMesh86'] } };
