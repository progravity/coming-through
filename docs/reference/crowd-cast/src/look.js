/* ---------- 7. Texture atlas: one 1024 px sheet per person ---------- */
const AT = { head: [0, 0, 512, 512], top: [512, 0, 512, 288], topArm: [512, 288, 256, 160], outArm: [768, 288, 256, 160], out: [512, 448, 512, 288], hips: [0, 512, 512, 144], leg: [0, 656, 512, 240], blink: [0, 896, 342, 84],
  shoe: [512, 736, 256, 144], hair: [768, 736, 192, 144], hat: [768, 880, 256, 144], bag: [512, 880, 256, 144], sw: [352, 896, 160, 128] };
// u runs left to right and v top to bottom, both 0..1 inside an area
const inArea = (k, u, v) => { const [x, y, w, h] = AT[k]; return [(x + 1.5 + clamp(u) * (w - 3)) / 1024, 1 - (y + 1.5 + clamp(v) * (h - 3)) / 1024]; };
const SW = ['skin', 'skinDark', 'hair', 'hairDark', 'sole', 'white', 'metal', 'dark', 'accent', 'lens', 'topTrim', 'outTrim', 'botTrim', 'shoe', 'hatTrim', 'bagTrim'];
const swatch = (n) => { const i = SW.indexOf(n); return [(352 + 16 + (i % 5) * 32) / 1024, 1 - (896 + 16 + floor(i / 5) * 32) / 1024]; };

/* ---------- 8. Cel shading ----------
   Light falls in flat steps, shade is tinted cool rather than gray, and a thin rim of light picks out edges. */
const rampTex = (() => { const d = new Uint8Array(256); for (let i = 0; i < 256; i++) { const x = i / 255; d[i] = 255 * (smoothstep(.505, .52, x) * .84 + smoothstep(.83, .845, x) * .16); } const t = new THREE.DataTexture(d, 256, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
const lines = { value: 0 };
const uSee = { value: new THREE.Vector4(0, 0, 0, 0) }; // where the player is, seen from the camera: people in between turn see-through
function celMaterial(map) {
  const m = new THREE.MeshToonMaterial({ map, gradientMap: rampTex, side: THREE.DoubleSide }); m.userData.blink = { value: 0 };
  m.onBeforeCompile = (s) => {
    s.uniforms.uBlink = m.userData.blink; s.uniforms.uSee = uSee; s.uniforms.uSolid = m.userData.solid ??= { value: 0 };
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform float uBlink, uSolid; uniform vec4 uSee;
void main() {
      if (uSee.w > .5 && uSolid < .5) { float D = vViewPosition.z, H = uSee.z, k = D / H; vec2 o = (vViewPosition.xy - uSee.xy * k) / vec2(.5, 1.12) / mix(.55, 1., clamp(k, 0., 1.));
        float gone = max((1. - smoothstep(.7, 1.15, length(o))) * smoothstep(.45, .95, H - D) * .86, 1. - smoothstep(.8, 1.7, D)); ivec2 q = ivec2(gl_FragCoord.xy) & 3; int b = ((q.x ^ q.y) & 1) * 8 + (q.y & 1) * 4 + (((q.x ^ q.y) >> 1) & 1) * 2 + ((q.y >> 1) & 1);
        if (gone > (float(b) + .5) / 16.) discard; }`).replace('#include <map_fragment>', `
      vec2 tuv = vMapUv; vec2 e0 = vec2(${((512 * (.5 - .06 / .18)) / 1024).toFixed(5)}, ${(1 - 512 * (1 - (.095 + .005) / .245) / 1024).toFixed(5)}), e1 = e0 + vec2(342., 84.) / 1024.;
      if (uBlink > .5 && tuv.x > e0.x + .004 && tuv.x < e1.x - .004 && tuv.y > e0.y + .004 && tuv.y < e1.y - .006) tuv += vec2(0., ${((1024 - 896 - 84) / 1024).toFixed(5)}) - e0;
      diffuseColor *= textureGrad(map, tuv, dFdx(vMapUv), dFdy(vMapUv));`)
      .replace('#include <opaque_fragment>', `float rim = smoothstep(.70, .74, 1. - abs(dot(normal, normalize(vViewPosition)))) * smoothstep(.0, .25, normal.y + .25 * normal.x);
      outgoingLight += diffuseColor.rgb * rim * .3;\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'cel'; return m;
}
const inkMat = new THREE.MeshBasicMaterial({ color: '#2a2030', side: THREE.BackSide });
inkMat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * .0032;'); };

/* ---------- 9. Color helpers ---------- */
const hex = (c) => new THREE.Color(c), css = (c) => `#${(c.isColor ? c : hex(c)).getHexString()}`;
const tint = (c, k, toward = '#3a2352') => css(hex(c).lerp(hex(toward), k)), light = (c, k) => css(hex(c).lerp(hex('#fff4e0'), k));
const lum = (c) => { const h = hex(c); return h.r * .3 + h.g * .59 + h.b * .11; };

/* ---------- 10. Painting a face, like an illustration ---------- */
const HX = (x) => (.5 + x / .18) * 512, HY = (y) => (1 - (y + .005) / .245) * 512;
function paintHead(c, P) {
  const F = P.face, skin = P.skin, sh = tint(skin, .24, '#7a2440'), dk = tint(skin, .55, '#4a1430'), f = P.sex === 'f', brow = lum(P.hairColor) > .45 ? tint(P.hairColor, .35, '#5a3a22') : css(P.hairColor);
  c.save(); c.beginPath(); c.rect(0, 0, 512, 512); c.clip(); c.fillStyle = skin; c.fillRect(0, 0, 512, 512); c.lineCap = c.lineJoin = 'round';
  const path = (pts, close) => { c.beginPath(); pts.forEach((p, i) => (i ? (p.length > 2 ? c.bezierCurveTo(HX(p[0]), HY(p[1]), HX(p[2]), HY(p[3]), HX(p[4]), HY(p[5])) : c.lineTo(HX(p[0]), HY(p[1]))) : c.moveTo(HX(p[0]), HY(p[1])))); if (close) c.closePath(); };
  const oval = (x, y, rx, ry, col, al = 1, rot = 0) => { c.globalAlpha = al; c.fillStyle = col; c.beginPath(); c.ellipse(HX(x), HY(y), rx * 2844, ry * 2090, rot, 0, TAU); c.fill(); c.globalAlpha = 1; };
  const line = (pts, col, w, al = 1) => { c.globalAlpha = al; c.strokeStyle = col; c.lineWidth = w; path(pts); c.stroke(); c.globalAlpha = 1; };
  // warmth on cheeks and nose
  for (const s of [1, -1]) { oval(s * .0475, .083, .0125, .0065, '#e0524a', f ? .13 : .07, s * -.25); }
  if (F.freckles) { const r = rng(F.seed); for (let i = 0; i < 26; i++) oval((r() * 2 - 1) * .05, .078 + r() * .022, .0009, .0011, dk, .4); }
  if (P.stubble) { c.globalAlpha = .2; c.fillStyle = tint(P.hairColor, .3); path([[-.09, .1], [-.055, .062], [-.032, .063, -.018, .069, 0, .061], [.018, .069, .032, .063, .055, .062], [.09, .1], [.09, -.01], [-.09, -.01]], true); c.fill(); c.globalAlpha = 1; }
  // age
  if (F.age > .3) { const a = F.age * .55; for (const s of [1, -1]) { line([[s * .0165, .072], [s * .026, .065, s * .029, .055, s * .0285, .047]], sh, 3.2, a); line([[s * .051, .112], [s * .056, .1115, s * .058, .11, s * .061, .107]], sh, 2.4, a); line([[s * .02, .1], [s * .028, .095, s * .038, .096, s * .043, .1]], sh, 2.6, a); } if (F.age > .6) for (const y of [.158, .167]) line([[-.03, y], [-.01, y + .004, .01, y + .004, .03, y]], sh, 2.4, a * .8); }
  const ex = F.eyeX, ey = .1135, ew = .0166 * F.eyeS, eh = .0099 * F.eyeS * F.eyeOpen, tilt = F.eyeTilt;
  for (const s of [1, -1]) {
    const X = (a) => s * (ex + a * ew), inn = [X(-1), ey - .0018 - tilt * .5], outn = [X(1), ey + .001 + tilt];
    const lid = [inn, [X(-.62), ey + eh * 1.05, X(.35), ey + eh * 1.35 + tilt * .5, ...outn]], low = [[X(.55), ey - eh * .95, X(-.4), ey - eh * 1.05, ...inn]], almond = [...lid, ...low];
    line([[X(-.8), ey + eh * .95], [X(-.3), ey + eh * 1.75, X(.5), ey + eh * 1.75, X(1.12), ey + eh * .75 + tilt]], sh, 3.4); // fold of the lid
    c.save(); path(almond, true); c.fillStyle = css(hex('#fbf6ef').lerp(hex(skin), .13)); c.fill(); c.clip();
    const ix = s * (ex - .0004) + F.gaze * .003, iy = ey + .0006, ir = .0092 * F.eyeS;
    oval(ix, iy, ir, ir * 1.36, tint(P.eyes, .6, '#120a18')); oval(ix, iy - .0004, ir * .8, ir * 1.08, P.eyes); oval(ix, iy - ir * .5, ir * .56, ir * .44, light(P.eyes, .5), .75); oval(ix, iy, ir * .42, ir * .58, '#130c14');
    c.globalAlpha = .3; c.fillStyle = '#4a3a70'; path([[X(-1.2), ey + .02], [X(1.2), ey + .02], [X(1.2), ey + eh * .55], [X(0), ey + eh * .75, X(-.5), ey + eh * .6, X(-1.2), ey + eh * .3]], true); c.fill(); c.globalAlpha = 1;
    oval(ix + .0026, iy + .0034, .0019, .0024, '#fff'); oval(ix - .003, iy - .0036, .001, .0012, '#fff', .8); c.restore();
    // upper lid and lashes: thick, tapering
    const th = f ? .0036 : .0024; c.fillStyle = f ? '#1c1218' : tint(brow, .55, '#120a10');
    path([inn, [X(-.62), ey + eh * 1.05, X(.35), ey + eh * 1.35 + tilt * .5, ...outn], ...(f ? [[X(1.26), ey + .0052 + tilt]] : [[X(1.08), ey + .0012 + tilt]]), [X(.8), ey + eh * 1.28 + th + tilt, X(-.5), ey + eh * 1.2 + th, ...inn]], true); c.fill();
    line([[X(.92), ey - .001 + tilt * .8], [X(.5), ey - eh * .95, X(0), ey - eh * 1.02, X(-.45), ey - eh * .86]], dk, 2.2, .55);
    // brow
    const by = ey + F.browY, bt = F.browT, bx = (a) => s * (ex - .0015 + a * .0205), ar = F.browArch;
    c.fillStyle = brow; path([[bx(-1), by - bt - F.browTilt], [bx(-.4), by + ar - bt * .8, bx(.4), by + ar * 1.6 - bt * .6, bx(1.08), by - .003 + F.browTilt * .4], [bx(.4), by + ar * 1.6 + bt * 1.5, bx(-.4), by + ar + bt * 1.7, bx(-1), by + bt - F.browTilt]], true); c.fill();
  }
  // nose and mouth
  for (const s of [1, -1]) { oval(s * .0062 * F.noseW, .0672, .0036, .0022, dk, .75, s * -.35); line([[s * .0128 * F.noseW, .0705], [s * .0158 * F.noseW, .073, s * .0155 * F.noseW, .078, s * .0125 * F.noseW, .0805]], sh, 3, .8); }
  const my = .0472, mw = F.mouthW, sm = F.smile, lp = F.lip, lipC = P.lipColor || css(hex(skin).lerp(hex('#a8283c'), f ? .42 : .24));
  const corner = my + sm; c.fillStyle = tint(lipC, .12); path([[-mw, corner], [-mw * .6, my + .0036 * lp + sm * .5, -.007, my + .0066 * lp, 0, my + .0046 * lp], [.007, my + .0066 * lp, mw * .6, my + .0036 * lp + sm * .5, mw, corner], [mw * .5, my - .0004, -mw * .5, my - .0004, -mw, corner]], true); c.fill();
  c.fillStyle = light(lipC, .1); path([[-mw * .94, corner - .0004], [-mw * .5, my - .0002, mw * .5, my - .0002, mw * .94, corner - .0004], [mw * .55, my - .0095 * lp, -mw * .55, my - .0095 * lp, -mw * .94, corner - .0004]], true); c.fill();
  oval(.002, my - .0042 * lp, .006, .0013, '#fff', f ? .3 : .12);
  if (F.teeth) { c.save(); path([[-mw * .82, corner - .0002], [-mw * .4, my + .0012, mw * .4, my + .0012, mw * .82, corner - .0002], [mw * .42, my - .0075, -mw * .42, my - .0075, -mw * .82, corner - .0002]], true); c.fillStyle = '#5a1622'; c.fill(); c.clip(); c.fillStyle = '#fffaf2'; c.fillRect(HX(-mw), HY(my + .003), mw * 2 * 2844, 14); c.restore(); }
  line([[-mw * 1.03, corner + .0004], [-mw * .5, my - .0006, mw * .5, my - .0006, mw * 1.03, corner + .0004]], tint(lipC, .62, '#30101c'), 3.2);
  for (const s of [1, -1]) line([[s * mw * 1.03, corner + .0004], [s * (mw * 1.03 + .0018), corner + .0026]], sh, 3); line([[-.007, my - .0135], [-.003, my - .0152, .003, my - .0152, .007, my - .0135]], sh, 3, .7);
  c.restore();
  // the same eyes, closed, for blinking
  const [bx0, by0, bw, bh] = AT.blink; c.save(); c.beginPath(); c.rect(bx0, by0, bw, bh); c.clip(); c.drawImage(c.canvas, HX(-.06), HY(.135), bw, bh, bx0, by0, bw, bh); c.translate(bx0 - HX(-.06), by0 - HY(.135));
  for (const s of [1, -1]) { const X = (a) => s * (ex + a * ew); c.fillStyle = skin; c.beginPath(); c.ellipse(HX(s * ex), HY(ey), ew * 1.3 * 2844, eh * 1.55 * 2090, 0, 0, TAU); c.fill(); line([[X(-1), ey - .001], [X(-.4), ey - eh * .95, X(.5), ey - eh * .95, X(1.1), ey + tilt]], f ? '#1c1218' : tint(brow, .55, '#120a10'), f ? 7 : 5); line([[X(-.7), ey + eh * .5], [X(-.2), ey + eh * 1.0, X(.4), ey + eh * 1.0, X(.95), ey + eh * .4]], sh, 3); }
  c.restore();
}
