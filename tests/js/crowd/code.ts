// The crowd and the player in the form runs.ts wants. scripts/crowd-fingerprints.mjs sends this into the page as text, so it may
// use nothing from outside itself. This is for the code as it was before it moved out of main.js.
import type { CrowdCode, PersonNow } from './runs.ts';

export function crowdCode(D: any): CrowdCode {
    const number = (value: unknown) => (typeof value === 'number' ? value : typeof value === 'boolean' ? Number(value) : NaN);
    const person = (p: any): PersonNow => ({
        x: p.x,
        z: p.z,
        head: p.head,
        numbers: [
            p.headTo, p.spin, p.v, p.vx, p.dir, p.still, p.wx, p.wz, p.rx, p.rz, p.kx, p.kz, p.pv, p.size, p.pointYaw, p.prop,
            p.lod, p.drawn, p.seen, p.wait, p.mesh.visible, p.mesh.position.x, p.mesh.position.z, p.mesh.rotation.y,
            D.groups.indexOf(p.party), p.actT, p.spot?.[0], p.spot?.[1], p.face, p.slot?.[0], p.slot?.[1], p.lastBump,
            p.react?.t0, p.react?.stop, p.react?.look, p.react?.end, p.hit?.x, p.hit?.z, p.hit?.k, p.hit?.twist,
            p.sp, p.slip, p.stun, p.cap, p.made, p.held, p.lastPhi, p.vz, p.actEnd, p.eyesEnd,
        ].map(number),
        doing: [p.act ?? null, p.act != null && p.act === p.habit, p.gaze ?? null, p.react?.act ?? null, p.react?.face ?? null],
        reaction: p.react?.end ?? null,
        bones: p.seen && p.motion ? p.bones : [],
    });
    return {
        useRandom: D.useRandom,
        fill(count) {
            D.state.count = count;
            D.fill();
        },
        join: D.join,
        quit: D.quit,
        step(dt) {
            D.step(dt);
            if (D.hero) { D.follow(dt); }
        },
        setWalking(on) { D.state.walk = on; },
        setSavings(on) { D.state.opt = on; },
        keys(codes) {
            D.input.keys.clear();
            for (const code of codes) { D.input.keys.add(code); }
        },
        stick(lean) {
            D.input.stick = lean ? { x: 0, y: 0, id: 1 } : null;
            D.input.x = lean?.x ?? 0;
            D.input.y = lean?.y ?? 0;
            D.input.hurry = lean?.hurry ?? false;
        },
        look(yaw) { D.view_.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)); },
        putPlayer(x, z, head) {
            Object.assign(D.hero, { x, z, head: Math.atan2(Math.sin(head), Math.cos(head)), sp: 0, spin: 0, kx: 0, kz: 0, stun: 0, slip: 0 });
            Object.assign(D.view_, { x, z });
        },
        putPerson(i, { x, z, head, speedX, speedZ, doing }) {
            const p = D.actors[i];
            const dir = speedZ >= 0 ? 1 : -1;
            Object.assign(p, { x, z, head: Math.atan2(Math.sin(head), Math.cos(head)), spin: 0, v: Math.abs(speedZ), vx: speedX, wx: speedX, wz: speedZ, kx: 0, kz: 0, react: null, still: doing !== 'walking' });
            if (doing === 'walking') { p.dir = dir; }
            p.spot = [x, z];
            p.face = p.head;
            p.act = doing === 'phone' ? D.doing(p, 'phone') : null;
        },
        people: () => D.actors.map(person),
        parties: () => D.groups.map((g: any) => ({
            x: g.mode === 'pause' ? g.cx : g.x,
            z: g.mode === 'pause' ? g.cz : g.z,
            mode: g.mode,
            kind: g.kind ?? null,
            size: g.m.length,
            numbers: [g.x, g.z, g.v, g.dir, g.lane, g.pace, g.next, g.t, g.talk, g.talkT, g.push, g.edge, g.back, g.cx, g.cz, g.sight?.[0], g.sight?.[1], g.cut].map(number),
        })),
        player: () => (D.hero ? { ...person(D.hero), bumps: D.tallyUp.bumps, meters: D.tallyUp.dist } : null),
        camera: () => [...D.camera.position.toArray(), ...D.camera.quaternion.toArray(), D.camera.fov, D.view_.yaw, D.view_.x, D.view_.z, D.view_.kick, D.centre],
        bubbles: () => D.bubbles.filter((b: any) => b.t <= b.life).map((b: any) => ({
            text: [...D.words].find(([, texture]: [string, unknown]) => texture === b.m.material.map)[0],
            by: D.actors.indexOf(b.p),
            numbers: [b.t, b.m.visible, ...(b.m.visible ? [...b.m.scale.toArray(), ...b.m.position.toArray()] : [])].map(number),
        })),
        tally: () => D.tally,
        solids: () => D.walkable.solids,
    };
}
