// The crowd and the player in the form runs.ts wants. scripts/crowd-fingerprints.mjs sends this into the page as text, so it may
// use nothing from outside itself.
import type { Hasher } from '../../../resources/js/game/core/hash.ts';
import type { Streams } from '../../../resources/js/game/core/rng.ts';
import type { CrowdPerson, Mover } from '../../../resources/js/game/crowd/person.ts';
import type { doing } from '../../../resources/js/game/people/movement/activities.ts';
import type { Park } from '../../../resources/js/game/places/park/park.ts';
import type { Player } from '../../../resources/js/game/player/player.ts';
import type { Promenade } from '../../../resources/js/game/promenade.ts';
import type { ActorBody } from '../../../resources/js/game/stage/actor.ts';
import type { Exact, RunCode } from './runs.ts';

/** What test-hooks.ts gives us in window.D, and scene.ts in Node. */
export interface CrowdParts {
    promenade: Promenade;
    park: Park;
    pool: ActorBody[];
    join(): void;
    quit(): void;
    doing: typeof doing;
    exact: Exact & { makeStreams(seed: number): Streams; Hasher: new () => Hasher };
}

export function runCode({ promenade, park, pool, join, quit, doing, exact }: CrowdParts): RunCode {
    const { crowd, input, view } = promenade;
    const { atan2, cos, sin, Hasher, makeStreams } = exact;
    const wrap = (angle: number) => atan2(sin(angle), cos(angle));

    /** Everything that's kept about anyone, so that any difference at all shows. NaN is something they haven't got. */
    const addMover = (hasher: Hasher, p: Mover) => {
        for (const value of [p.x, p.z, p.head, p.headTo, p.spin, p.v, p.pv, p.wx, p.wz, p.rx, p.rz, p.kx, p.kz, p.size, p.pointYaw, p.hit?.x, p.hit?.z, p.hit?.k, p.hit?.twist]) {
            hasher.f64(value ?? NaN);
        }
        hasher.str(JSON.stringify([p.act, p.gaze]));
    };
    const addPerson = (hasher: Hasher, p: CrowdPerson) => {
        addMover(hasher, p);
        for (const value of [p.dir, p.vx, p.gestureIn, p.spot?.[0], p.spot?.[1], p.face, ...p.place, p.lastBump, p.wasX, p.wasZ, p.reaction?.age, p.reaction?.stopFor, p.reaction?.lookFor, p.reaction?.lasts]) {
            hasher.f64(value ?? NaN);
        }
        hasher.bool(p.task.name === 'pause').str(JSON.stringify([p.habit, p.rest ?? null, p.reaction?.act ?? null]));
    };
    const addPlayer = (hasher: Hasher, p: Player) => {
        addMover(hasher, p);
        for (const value of [p.speed, p.momentum, p.asked, p.swung, p.recharging, p.refused, p.made, p.short, p.limit, p.handUntil, p.lookUntil, p.bumps, p.meters]) { hasher.f64(value ?? NaN); }
        hasher.str(JSON.stringify(p.effects));
        for (const value of [view.yaw, view.swung, view.pitch, view.x, view.z, view.back, view.shake]) { hasher.f64(value); }
        for (const { givesWay, givesWayTo, lastTouch, lastCloseCall, nearing, reaction, task } of crowd.people) {
            hasher.f64(lastTouch ?? NaN).f64(lastCloseCall ?? NaN).bool(nearing ?? false).f64(givesWay ?? NaN).f64(givesWayTo ?? NaN);
            hasher.str(JSON.stringify([task, reaction?.after ?? null]));
        }
    };

    return {
        exact,
        start(seed, count) {
            quit();
            input.release();
            crowd.walking = true;
            promenade.fill(pool, count, makeStreams(seed));
        },
        join,
        quit,
        step: () => promenade.step(),
        setWalking(on) { crowd.walking = on; },
        keys(codes) {
            input.keys.clear();
            for (const code of codes) { input.keys.add(code); }
        },
        stick(lean) {
            input.thumb = lean ? { x: 0, y: 0, id: 1 } : null;
            Object.assign(input.thumbLean, lean ?? { x: 0, y: 0 });
        },
        shout: () => input.shout(),
        look(yaw) { view.yaw = wrap(yaw); },
        putPlayer(x, z, head) {
            Object.assign(promenade.player!, { x, z, head: wrap(head), speed: 0, momentum: 0, spin: 0, kx: 0, kz: 0, effects: [], recharging: 0, made: 0, short: 0, limit: undefined });
            Object.assign(view, { x, z });
        },
        putPerson(i, { x, z, head, speedX, speedZ, doing: activity }) {
            const p = crowd.people[i];
            const walking = activity === 'walking';
            Object.assign(p, { x, z, wasX: x, wasZ: z, head: wrap(head), spin: 0, v: Math.abs(speedZ), vx: speedX, wx: speedX, wz: speedZ, kx: 0, kz: 0, reaction: null, givesWay: undefined, task: { name: walking ? 'walk' : 'pause' } });
            if (walking) { p.dir = speedZ >= 0 ? 1 : -1; }
            p.spot = [x, z];
            p.face = p.head;
            p.act = activity === 'phone' ? doing(p, 'phone') : null;
        },
        people: () => crowd.people,
        parties: () => crowd.parties,
        player: () => promenade.player,
        solids: () => park.walkable.solids,
        hash() {
            const hasher = new Hasher();
            hasher.u32(promenade.steps).f64(crowd.surroundings.center);
            for (const party of crowd.parties) {
                const { x, z, speed, pace, lane, aside, walkFor, timeLeft, talking, talkingFor, stopLane, laneBefore, center, sight, cutAt } = party;
                for (const value of [x, z, speed, pace, lane, aside, walkFor, timeLeft, talking, talkingFor, stopLane, laneBefore, center?.x, center?.z, sight?.x, sight?.z, cutAt]) {
                    hasher.f64(value ?? NaN);
                }
                hasher.u32(party.people.length).str(party.mode).str(party.kind ?? '');
            }
            for (const person of crowd.people) { addPerson(hasher, person); }
            if (promenade.player) { addPlayer(hasher, promenade.player); }
            return hasher.digest();
        },
    };
}
