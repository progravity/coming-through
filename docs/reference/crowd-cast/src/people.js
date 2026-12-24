/* ---------- 18. Choosing people and outfits ---------- */
const SKINS = ['#fbdcc6', '#f3c5a4', '#e6ad83', '#d09566', '#b57a4e', '#925c3a', '#6f442c', '#512f20'];
const HAIRS = ['#1b1619', '#2e1f1a', '#4a2f20', '#74482a', '#a5713c', '#dcb265', '#b4512b', '#a39c96', '#e4ded6'], EYES = ['#5a3820', '#7a4e26', '#3f7ba8', '#4d8a5a', '#6d7a83', '#3a2a22'];
const PAL = { // [top, second top color, layer, bottom, shoes, accent]
  sunny: [['#ffb63d', '#fff4dc', '#3f6fa8', '#3b5f8f', '#f7f4ec', '#e8553d'], ['#f0604d', '#ffe3b8', '#e9dcc3', '#4a6d9c', '#fbf6ea', '#2f9c95']], fresh: [['#4cb7ae', '#fdf5e2', '#f2c14e', '#e6d6b8', '#fffaf0', '#ee6c4d'], ['#7cc6e8', '#fffbf0', '#2f4b73', '#d9c7a3', '#f7f4ec', '#f0604d']],
  street: [['#f7f3ea', '#e14b3c', '#3a3f4d', '#2d3340', '#f4efe4', '#e14b3c'], ['#2f3440', '#ffc94d', '#c8553d', '#3f4654', '#ffffff', '#ffc94d']], berry: [['#d9477a', '#ffe0e4', '#5a3d7a', '#33425e', '#f7f0ea', '#ffb63d'], ['#8f6bc4', '#f6ecff', '#e9e2d4', '#44506b', '#faf5ea', '#ef7d9d']],
  earth: [['#c4673c', '#f5dfbd', '#6d7a4a', '#a98d63', '#6b4a32', '#e9b44c'], ['#e9dcc0', '#8a4b32', '#8a5a3a', '#54603f', '#5a3e2c', '#c4673c']], navy: [['#f8f5ee', '#2f5d9b', '#27395c', '#cdb48a', '#8a5a3a', '#d9483b'], ['#8fb4dc', '#ffffff', '#2c3c5a', '#4b5568', '#5b3c2b', '#d9a441']], leaf: [['#5a9e5c', '#f7f1d8', '#2f5544', '#d8c8a4', '#f5f1e6', '#f2b134'], ['#f3efe2', '#3f8a5f', '#d0803a', '#3e5a80', '#fffaf0', '#3f8a5f']],
};
const DENIMS = ['#3c5f93', '#2c4468', '#6f97c4', '#2b2f3a'];
function rollPerson(seed, fixed = {}) {
  const r = rng(seed * 7919 + 13), ch = (p) => r() < p, type = fixed.type || pick(r, Object.keys(TYPES)), T = TYPES[type], f = T.sex === 'f', skI = floor(r() * 8);
  const face = rollFace(r, T), old = face.age > .55, dark = skI >= 5; let hairColor = old ? pick(r, ['#a39c96', '#e4ded6', '#8d8580']) : dark ? pick(r, HAIRS.slice(0, 3)) : skI >= 3 ? pick(r, HAIRS.slice(0, 5)) : pick(r, HAIRS.slice(1, 7));
  let hair = f ? pick(r, dark ? ['afro', 'curls', 'bun', 'ponytail', 'long', 'bob', 'wavy'] : ['long', 'wavy', 'bob', 'ponytail', 'bun', 'pixie', 'long', 'wavy']) : pick(r, dark ? ['buzz', 'crop', 'curls', 'afro', 'bald', 'buzz'] : ['crop', 'quiff', 'sidepart', 'messy', 'buzz', 'curls', old ? 'bald' : 'messy']);
  const o = { seed, type, skin: SKINS[skI], face, hairColor, hair, eyes: skI < 3 ? pick(r, EYES) : pick(r, ['#5a3820', '#3a2a22', '#7a4e26']), beard: !f && ch(.42) ? pick(r, ['full', 'full', 'goatee', 'tash', 'big']) : null, walk: pick(r, Object.keys(WALKS).filter((k) => (f ? k !== 'swagger' : k !== 'sway'))) };
  o.stubble = !f && !o.beard && ch(.45); rollOutfit(o, r); return Object.assign(o, fixed);
}
function rollOutfit(o, r) {
  const ch = (p) => r() < p, f = TYPES[o.type].sex === 'f', [c1, c2, c3, c4, c5, c6] = pick(r, PAL[pick(r, Object.keys(PAL))]), den = pick(r, DENIMS), plain = (x) => ({ col: x });
  const looks = [
    () => ({ top: 'tee', outer: 'none', bottom: pick(r, ['shorts', 'cargo', 'slim', 'straight', 'chinos']), shoes: pick(r, ['sneaker', 'sneaker', 'hightop']) }), () => ({ top: 'tee', outer: pick(r, ['flannel', 'denim', 'bomber', 'vest']), bottom: pick(r, ['slim', 'straight', 'chinos', 'joggers']), shoes: pick(r, ['sneaker', 'hightop', 'boot']) }),
    () => ({ top: 'tee', outer: 'hoodie', bottom: pick(r, ['joggers', 'slim', 'shorts', 'straight']), shoes: pick(r, ['sneaker', 'hightop']) }), () => ({ top: pick(r, ['polo', 'shirt']), outer: 'none', bottom: pick(r, ['chinos', 'shorts', 'straight']), shoes: pick(r, ['loafer', 'sneaker']) }),
    () => ({ top: 'tucked', outer: ch(.55) ? 'blazer' : 'none', bottom: pick(r, ['chinos', 'chinos', 'slim']), shoes: 'loafer' }), () => ({ top: 'sweater', outer: 'none', bottom: pick(r, ['chinos', 'straight', 'slim']), shoes: pick(r, ['boot', 'loafer', 'sneaker']) }), () => ({ top: 'long', outer: ch(.45) ? 'vest' : 'none', bottom: pick(r, ['straight', 'chinos', 'slim']), shoes: pick(r, ['boot', 'sneaker']) }),
  ];
  if (f) looks.push(() => ({ top: 'dress', outer: ch(.4) ? 'denim' : 'none', bottom: 'skirt', shoes: pick(r, ['sneaker', 'loafer']) }), () => ({ top: pick(r, ['vneck', 'tank', 'tucked']), outer: ch(.35) ? pick(r, ['denim', 'bomber']) : 'none', bottom: pick(r, ['skirt', 'pleated', 'maxi']), shoes: pick(r, ['sneaker', 'loafer', 'boot']) }), () => ({ top: pick(r, ['tank', 'vneck']), outer: ch(.4) ? 'hoodie' : 'none', bottom: pick(r, ['leggings', 'shorts', 'capris', 'slim']), shoes: 'sneaker' })); else looks.push(() => ({ top: 'tank', outer: 'none', bottom: pick(r, ['shorts', 'cargo', 'joggers']), shoes: 'sneaker' }));
  const L = pick(r, looks)(); if (TOPS[L.top].tuck && ['tucked'].includes(L.top) && BOTTOMS[L.bottom].skirt) L.top = 'vneck';
  const pat = { tee: ['', 'graphic', 'graphic', 'stripes', 'block', 'raglan', 'wide'], vneck: ['', '', 'stripes', 'dots'], polo: ['', 'wide', 'block'], shirt: ['', 'plaid', 'pin', 'floral', 'dots'], tucked: ['', '', 'pin'], long: ['stripes', '', 'raglan', 'wide'], sweater: ['', 'wide', 'block', 'stripes'], tank: ['', 'graphic', 'stripes'], dress: ['floral', 'dots', '', 'floral', 'stripes'] }[L.top], den2 = L.outer === 'denim';
  Object.assign(o, L, { hat: ch(.2) ? 'cap' : ch(.09) ? (f ? 'sunhat' : 'beanie') : ch(.05) ? 'beanie' : 'none', glasses: ch(.16) ? pick(r, ['round', 'square']) : ch(.12) ? 'shades' : 'none', bag: ch(.2) ? 'backpack' : ch(.16) ? 'crossbody' : ch(.08) ? 'waist' : 'none' });
  const jean = ['slim', 'straight'].includes(L.bottom), smart = L.top === 'tucked', topc = smart ? pick(r, ['#fbf8f0', '#cfe0f2', '#f7dcd6']) : c1;
  o.colors = { top: { col: topc, col2: smart ? '#8fa9cc' : c2, pat: pick(r, pat), trim: !smart && ch(.3) ? c2 : null }, outer: { col: den2 ? pick(r, ['#5b83b5', '#3d5f92', '#87a9cf']) : L.outer === 'flannel' ? pick(r, ['#c8463a', '#3f7a5c', '#3c5f93', c3]) : c3, col2: L.outer === 'flannel' ? '#2b2f3a' : c6, pat: L.outer === 'flannel' ? 'plaid' : '' },
    bottom: { col: jean ? den : L.bottom === 'leggings' ? pick(r, ['#2f3440', c4, '#4b3f5e']) : BOTTOMS[L.bottom].skirt ? pick(r, [c4, c6, c3]) : L.bottom === 'cargo' ? pick(r, ['#a8946a', '#6d7a4a', '#c9b68c']) : c4, col2: c6, pat: L.bottom === 'pleated' && ch(.5) ? 'plaid' : L.bottom === 'maxi' && ch(.5) ? 'floral' : '', belt: smart ? '#5b3c2b' : null }, shoes: { col: L.shoes === 'boot' ? pick(r, ['#9a6236', '#5a3e2c', '#3a3236']) : L.shoes === 'loafer' ? pick(r, ['#6b432c', '#3a2c2c', '#a5713c']) : pick(r, [c5, c5, c6, '#3a3f4d']), col2: c6 }, hat: { col: pick(r, [c6, c3, '#2f3440']), col2: '#fff4dc' }, bag: { col: pick(r, [c6, c3, '#8a5a3a', '#4a5264']) } };
  if (o.hat === 'sunhat') o.colors.hat = { col: '#ecd3a0', col2: c6 }; return o;
}
/* ---------- 19. Building one person ---------- */
const scratch = atlasCv(), sctx = scratch.getContext('2d', { willReadFrequently: true });
function buildPerson(o, close = true) {
  const T = TYPES[o.type], B = makeBody(T), Sk = new Skin(), level = close ? 2 : 1, q = close; B.hs = 1.055 * lerp(1, T.tall, .35);
  const H = makeHead(o.face, T), hat = o.hat && o.hat !== 'none', hair = hat && o.hair === 'afro' ? 'curls' : hat && o.hair === 'bun' ? 'ponytail' : o.hair;
  const top = TOPS[o.top], G = OUTERS[o.outer], D = top.dress; addSkin(Sk, B, o, level);
  if (D) addLower(Sk, B, D, level); else addLower(Sk, B, BOTTOMS[o.bottom], level);
  const low = D || BOTTOMS[o.bottom], under = low.skirt ? .012 : low.ease, tuck = low.skirt && !D ? { tuck: true, hem: 1.0, gather: 0, ease: min(top.ease, .01) } : {};
  addUpper(Sk, B, { ...top, ...tuck, ...(G && G.sleeve ? { sleeve: 0, ease: min(top.ease, .009), collar: G.hood || G.collar === 'shirt' ? null : top.collar, gather: 0, hem: D || tuck.hem ? tuck.hem || top.hem : max(top.hem, G.hem + .008) } : {}) }, 'top', level, 0, top.tuck || tuck.tuck ? 0 : under);
  if (G) addUpper(Sk, B, G, 'out', level, .006, under + .004); addShoes(Sk, B, o.shoes, level); addBag(Sk, B, o.bag, q);
  addHead(Sk, B, H, q); if (!HAIR[hair]?.fall && hair !== 'afro') addEars(Sk, B, H, q); addHair(Sk, B, H, hair, q, hat); addBeard(Sk, B, H, o.beard, q); addHat(Sk, B, H, o.hat, q); addGlasses(Sk, B, H, o.glasses, q);
  paintPerson(sctx, o); const cv = document.createElement('canvas'); cv.width = cv.height = close ? 1024 : 512; cv.getContext('2d').drawImage(scratch, 0, 0, cv.width, cv.height);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const mat = celMaterial(tex), geo = Sk.geometry();
  // how far the arms must hang out to clear the hips and clothes
  const P = hang(B, (G || top).fall, 0, 0), thick = (G ? G.ease : top.ease) + (G && G.sleeve ? G.wide : 0); let armNeed = 0; for (let y = .92; y < 1.2; y += .04) armNeed = max(armNeed, (P(y)[0] + thick + B.armR(1.417 - y)[0] + .004 - T.sh) / (1.417 - y));
  return { o, geo, mat, tex, bp: B.bp, B, armNeed: clamp(armNeed, 0, .42), tris: geo.index.count / 3 };
}
function makeActor(body, r) {
  const mesh = new THREE.SkinnedMesh(body.geo, body.mat), bp = body.bp, bones = BONES.map((n) => { const b = new THREE.Bone(); b.name = n; return b; });
  BONES.forEach((n, i) => { const q = PARENT[n] ? bp[PARENT[n]] : [0, 0, 0]; bones[i].position.set(...add(bp[n], q, -1)); if (PARENT[n]) bones[BI[PARENT[n]]].add(bones[i]); });
  // the skeleton lives in the person's own space, so walking around the world never touches it: bones are only redone when the pose changes
  bones[0].updateMatrixWorld(true); const sk = new THREE.Skeleton(bones), redo = sk.update.bind(sk); sk.dirty = true; sk.update = () => { if (sk.dirty) { sk.dirty = false; redo(); } }; mesh.bindMode = 'detached'; mesh.bind(sk, new THREE.Matrix4()); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
  const ink = new THREE.SkinnedMesh(body.geo, inkMat); ink.bindMode = 'detached'; ink.bind(sk, mesh.bindMatrix); ink.frustumCulled = false; mesh.boundingSphere = ink.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.3); ink.visible = false; mesh.add(ink);
  const tw = body.B.twist(.53), grip = (s) => { const n = add(body.B.armIn(s).map((x) => x * cos(tw)), [0, 0, 1], -sin(tw)), d = body.B.armDir(s), a = norm(cross(d, n)); return new THREE.Vector3(...a); };
  return { mesh, ink, bones, body, style: rollStyle(r, body.o), leg: measureLegs(bp), legScale: TYPES[body.o.type].tall, size: 1, armNeed: body.armNeed, blinkU: body.mat.userData.blink, grip: { L: grip(1), R: grip(-1) }, phase: r(), v: 0, x: 0, z: 0, vx: 0, dir: 1, lane: 0, pause: 0, next: 4 + r() * 24, look: 0, lookNow: 0, lookV: 0, lookIn: r() * 3, nod: 0, nodNow: 0, blink: r() * 4 };
}
