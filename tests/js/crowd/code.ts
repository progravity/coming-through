// The crowd and the player in the form runs.ts wants. scripts/crowd-fingerprints.mjs sends this into the page as text, so it may
// use nothing from outside itself.
import type { doing } from '../../../resources/js/game/people/movement/activities.ts';
import type { Promenade } from '../../../resources/js/game/promenade.ts';
import type { Party } from '../../../resources/js/game/crowd/party.ts';
import type { CrowdPerson } from '../../../resources/js/game/crowd/person.ts';
import type { Player } from '../../../resources/js/game/player/player.ts';
import type { Actor, CrowdActor, PlayerActor } from '../../../resources/js/game/stage/actor.ts';
import type { Cast } from '../../../resources/js/game/stage/cast.ts';
import type { Stage } from '../../../resources/js/game/stage/stage.ts';
import type { Park } from '../../../resources/js/game/places/park/park.ts';
import type { CrowdCode, PersonNow } from './runs.ts';

/** Someone who is in the crowd or the player, so may be missing what only the other has. */
type Anyone = Actor & { party: Party | null; head: number } & Partial<Omit<CrowdPerson, 'party' | keyof Actor>> & Partial<Omit<Player, 'party' | keyof Actor>>;

/** What main.js gives us in window.D, and scene.ts in Node. */
export interface CrowdParts {
    promenade: Promenade;
    cast: Cast;
    stage: Stage;
    park: Park;
    state: { count: number };
    fill(): void;
    join(): void;
    quit(): void;
    step(dt: number): void;
    follow(dt: number): void;
    useRandom(random: () => number): void;
    doing: typeof doing;
}

/**
 * The numbers go in the order the demo's own code was recorded in, with NaN for what someone hasn't got. `still` was one of those
 * until someone's first stop.
 */
export function crowdCode({ promenade, cast, stage, park, state, fill, join, quit, step, follow, useRandom, doing }: CrowdParts): CrowdCode {
    const { crowd, input, view } = promenade;
    const { atan2, cos, sin } = Math;
    const wrap = (angle: number) => atan2(sin(angle), cos(angle));
    const number = (value: unknown) => (typeof value === 'number' ? value : typeof value === 'boolean' ? Number(value) : NaN);
    const person = (p: Anyone): PersonNow => ({
        x: p.x,
        z: p.z,
        head: p.head,
        numbers: [
            p.headTo, p.spin, p.v, p.vx, p.dir ?? (cos(p.head) >= 0 ? 1 : -1), p.spot && p.still, p.wx, p.wz, p.rx, p.rz, p.kx, p.kz, p.pv, p.size, p.pointYaw, p.prop,
            p.lod, p.drawn, p.seen, p.wait, p.mesh.visible, p.mesh.position.x, p.mesh.position.z, p.mesh.rotation.y,
            p.party ? crowd.parties.indexOf(p.party) : -1, p.gestureIn, p.spot?.[0], p.spot?.[1], p.face, p.place?.[0] ?? 0, p.place?.[1] ?? 0, p.lastBump,
            p.reaction?.age, p.reaction?.stopFor, p.reaction?.lookFor, p.reaction?.lasts, p.hit?.x, p.hit?.z, p.hit?.k, p.hit?.twist,
            p.speed, p.slip, p.stagger, p.limit, p.made, p.askedFor, p.lastAsked, p.vz, p.handUntil, p.lookUntil,
        ].map(number),
        doing: [p.act ?? null, p.act != null && p.act === p.habit, p.gaze ?? null, p.reaction?.act ?? null, p.reaction?.faces ?? null],
        reaction: p.reaction?.lasts ?? null,
        bones: p.seen && p.motion ? p.bones : [],
    });
    return {
        useRandom,
        fill(count) {
            state.count = count;
            fill();
        },
        join,
        quit,
        step(dt) {
            step(dt);
            follow(dt);
        },
        setWalking(on) { crowd.walking = on; },
        setSavings(on) { cast.detail.savings = on; },
        keys(codes) {
            input.keys.clear();
            for (const code of codes) { input.keys.add(code); }
        },
        stick(lean) {
            input.thumb = lean ? { x: 0, y: 0, id: 1 } : null;
            Object.assign(input.thumbLean, lean ?? { x: 0, y: 0, hurry: false });
        },
        look(yaw) { view.yaw = wrap(yaw); },
        putPlayer(x, z, head) {
            Object.assign(promenade.player!, { x, z, head: wrap(head), speed: 0, spin: 0, kx: 0, kz: 0, stagger: 0, slip: 0 });
            Object.assign(view, { x, z });
        },
        putPerson(i, { x, z, head, speedX, speedZ, doing: activity }) {
            const p = crowd.people[i];
            const walking = activity === 'walking';
            Object.assign(p, { x, z, head: wrap(head), spin: 0, v: Math.abs(speedZ), vx: speedX, wx: speedX, wz: speedZ, kx: 0, kz: 0, reaction: null, still: !walking });
            if (walking) { p.dir = speedZ >= 0 ? 1 : -1; }
            p.spot = [x, z];
            p.face = p.head;
            p.act = activity === 'phone' ? doing(p, 'phone') : null;
        },
        people: () => (cast.actors as (CrowdActor | PlayerActor)[]).map(person),
        parties: () => crowd.parties.map((party) => {
            const { people, x, z, speed, dir, lane, pace, walkFor, timeLeft, talking, talkingFor, aside, stopLane, laneBefore, center, sight, cutAt } = party;
            const stopped = party.mode === 'stop';
            return {
                x: stopped ? center!.x : x,
                z: stopped ? center!.z : z,
                mode: { walk: 'go', aim: 'aim', stop: 'pause' }[party.mode],
                kind: party.kind ?? null,
                size: people.length,
                numbers: [x, z, speed, dir, lane, pace, walkFor, timeLeft, talking, talkingFor, aside, stopLane, laneBefore, center?.x, center?.z, sight?.x, sight?.z, cutAt].map(number),
            };
        }),
        player: () => (promenade.player ? { ...person(promenade.player), bumps: promenade.player.bumps, meters: promenade.player.meters } : null),
        camera: () => {
            const { camera } = stage;
            return [...camera.position.toArray(), ...camera.quaternion.toArray() as number[], camera.fov, view.yaw, view.x, view.z, view.shake, crowd.surroundings.center];
        },
        // until they're gone, and with where they are only while they show
        bubbles: () => cast.bubbles.list.filter(({ age }) => age <= 1.7).map(({ age, sprite, speaker, text }) => ({
            text,
            by: cast.actors.indexOf(speaker),
            numbers: [age, Number(sprite.visible), ...(sprite.visible ? [...sprite.scale.toArray(), ...sprite.position.toArray()] : [])],
        })),
        tally: () => cast.detail.shown,
        solids: () => park.walkable.solids,
    };
}
