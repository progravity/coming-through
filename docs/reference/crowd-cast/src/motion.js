/* ---------- Ways of walking, and measuring a body ---------- */
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
// Twelve ways of walking. Each person has one, colored by their body type and a little chance.
// pace m/s · stride length · arm swing · elbow bend · yaw: shoulders against hips · list: hip drop · roll: chest leans over the standing leg
// bob: rise and fall · lift: how high the foot swings · low: how bent the knees stay · toe: feet turned out · track: gap between the feet
const W0 = { pace: 1.2, stride: 1, arm: 0.9, elbow: 0.25, yaw: 0.085, list: 0.045, roll: 0.01, bob: 0.9, lift: 0.03, low: 0, toe: 0.12, track: 0.06, lean: 0.03, head: 0.03, out: 0, push: 1 };
const WALKS = {
  bouncy:  { name: 'Bouncy', pace: 1.3, stride: 0.95, arm: 1.15, elbow: 0.42, bob: 1.65, lift: 0.055, push: 1.2, out: 0.1, lean: 0.0, head: -0.03 },
  brisk:   { name: 'Brisk', pace: 1.55, stride: 1.1, arm: 1.2, elbow: 0.8, yaw: 0.12, bob: 0.8, track: 0.035, lean: 0.075, head: 0.0, push: 1.15, out: 0.09 },
  stroll:  { name: 'Slow stroll', pace: 0.86, stride: 0.88, arm: 0.5, elbow: 0.15, yaw: 0.05, bob: 0.6, lift: 0.018, toe: 0.24, track: 0.075, lean: -0.03, head: 0.02, push: 0.75 },
  sway:    { name: 'Swaying', pace: 1.12, stride: 1.0, arm: 0.85, elbow: 0.2, yaw: 0.14, list: 0.115, track: 0.018, toe: 0.08, lean: -0.015 },
  amble:   { name: 'Ambling', pace: 1.0, stride: 1.0, arm: 0.85, elbow: 0.22, yaw: 0.095, list: 0.04, roll: 0.006, bob: 0.75, toe: 0.17, track: 0.062, lean: -0.012, head: 0.01, push: 0.9 },
  easy:    { name: 'Easy', pace: 1.05, stride: 0.98, arm: 0.8, elbow: 0.2, bob: 0.8 },
  swagger: { name: 'Swagger', pace: 1.08, stride: 1.1, arm: 1.1, elbow: 0.35, yaw: 0.15, roll: 0.028, bob: 1.1, toe: 0.22, track: 0.07, out: 0.1, lean: -0.045, head: -0.04 },
  light:   { name: 'Light', pace: 1.28, stride: 0.86, arm: 0.6, elbow: 0.45, yaw: 0.06, bob: 1.25, lift: 0.04, track: 0.025, toe: 0.04, lean: 0.0, head: -0.03 },
  loose:   { name: 'Loose-limbed', pace: 1.22, stride: 1.12, arm: 1.5, elbow: 0.1, yaw: 0.12, bob: 1.35, low: 0.012, toe: 0.2, lean: 0.045, head: 0.08 },
  bustle:  { name: 'Bustling', pace: 1.32, stride: 0.76, arm: 0.9, elbow: 0.85, yaw: 0.1, list: 0.07, roll: 0.012, bob: 0.7, lift: 0.024, lean: 0.06, out: 0.07 },
  march:   { name: 'Upright', pace: 1.38, stride: 1.05, arm: 1.0, elbow: 0.12, yaw: 0.05, list: 0.025, bob: 0.95, toe: 0.05, lean: -0.035, head: -0.05 },
  drift:   { name: 'Head-down', pace: 0.98, stride: 0.93, arm: 0.35, elbow: 0.35, yaw: 0.05, bob: 0.55, lift: 0.015, low: 0.008, lean: 0.1, head: 0.2, push: 0.8 },
};
function rollStyle(r, o) {
  const u = (a, b) => a + (b - a) * r(), j = () => u(0.93, 1.07), k = { ...W0, ...WALKS[o.walk] };
  const heavy = Math.max(0, TYPES[o.type].heavy), slim = Math.max(0, -TYPES[o.type].heavy);
  return {
    pace: k.pace * j() * (1 - heavy * 0.35), stride: k.stride * u(0.97, 1.03) * (1 - heavy * 0.3 + slim * 0.2), arm: k.arm * j(), armBias: u(-0.14, 0.14), elbow: k.elbow * j(),
    yaw: k.yaw * j(), list: k.list * j() * (TYPES[o.type].sex === 'f' ? 1.25 : 0.95), roll: k.roll + heavy * 0.03, sway: 0.014 + k.track * 0.1 + heavy * 0.015, bob: k.bob * j(), lift: k.lift, low: k.low, push: k.push,
    lean: k.lean + u(-0.01, 0.01), headDown: k.head + u(-0.015, 0.015), toeOut: k.toe * j() + heavy * 0.12, track: k.track * (TYPES[o.type].sex === 'f' ? 0.85 : 1) + heavy * 0.07, out: k.out * 0.5 + heavy * 0.1,
    shoulders: u(-0.03, 0.05), side: r() < 0.5 ? 1 : -1, seed: r() * 100, lag: u(0.2, 0.5), idleArm: r(),
  };
}
const T3 = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3(), e: new THREE.Vector3(),
  m: new THREE.Matrix4(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), q3: new THREE.Quaternion() };
// the rotation whose "down" is dir and whose front is as near pole as it can be
function limbQuat(dir, pole, out) {
  const y = T3.a.copy(dir).multiplyScalar(-1).normalize(), x = T3.b.crossVectors(y, pole).normalize(), z = T3.c.crossVectors(x, y);
  return out.setFromRotationMatrix(T3.m.makeBasis(x, y, z));
}

const ZAX = new THREE.Vector3(0, 0, 1);
// measure a body once so the solver knows its limbs
function measureLegs(bp) {
  const L = { hipsY: bp.hips[1], hipsZ: bp.hips[2], hipY: bp.thighL[1], ankleY: bp.footL[1] }, Z = new THREE.Vector3(0, 0, 1);
  for (const N of ['L', 'R']) {
    const h = V(bp['thigh' + N]), k = V(bp['shin' + N]), a = V(bp['foot' + N]);
    L.thigh = h.distanceTo(k); L.shin = k.distanceTo(a);
    L[N] = { ankle: a, hipOff: h.clone().sub(V(bp.hips)),
      thighInv: limbQuat(k.clone().sub(h), Z, new THREE.Quaternion()).invert(), shinInv: limbQuat(a.clone().sub(k), Z, new THREE.Quaternion()).invert() };
  }
  return L;
}
