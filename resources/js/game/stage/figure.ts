// Someone on the path as they're drawn. The crowd and the player move in fixed steps, and a frame hardly ever falls just at the
// end of one, so everyone is shown part of the way from where they were before the latest step to where they are after it. That
// goes for all of how they move: a body steps, turns and leans by it, and would tremble if any of it came in jumps.
//
// Everything here goes one way. A figure looks at a person, and nothing a figure does ever reaches them.
import type { Mover, Movement } from '../crowd/person.ts';
import { lookAhead } from '../crowd/person-walk.ts';
import type { Shove } from '../people/movement/walker.ts';
import type { Ground } from '../player/obstacles.ts';
import type { Player } from '../player/player.ts';
import { lookAhead as lookAheadOfPlayer, type Steering } from '../player/steering.ts';
import { lerp, wrapAngle } from '../shared/math.ts';
import type { Actor } from './actor.ts';

const { abs, min } = Math;

/** Further than this in one step is being put somewhere else, not walking. */
const PUT_ELSEWHERE = 1;

export type OnPathActor = Actor & Movement;
export type PlayerActor = Actor & Steering;

const betweenAngles = (from: number, to: number, share: number): number => wrapAngle(from + wrapAngle(to - from) * share);

const stepSpeed = ({ v, pv }: Movement): number => pv ?? v;

function copyMovement(from: Movement, to: Movement): void {
    to.x = from.x;
    to.z = from.z;
    to.head = from.head;
    to.headTo = from.headTo;
    to.spin = from.spin;
    to.v = from.v;
    to.pv = stepSpeed(from);
    to.wx = from.wx;
    to.wz = from.wz;
    to.rx = from.rx;
    to.rz = from.rz;
    to.kx = from.kx;
    to.kz = from.kz;
    to.stopsAt = from.stopsAt;
}

export class Figure<M extends Mover = Mover, A extends OnPathActor = OnPathActor> {
    readonly actor: A;
    readonly person: M;
    private readonly before: Movement;
    /** The last shove their body was told of. */
    private felt: Shove | null = null;

    constructor(actor: Actor, person: M) {
        this.person = person;
        this.before = { x: 0, z: 0, head: 0, headTo: 0, spin: 0, v: 0, wx: 0, wz: 0, rx: 0, rz: 0, kx: 0, kz: 0 };
        copyMovement(person, this.before);
        copyMovement(person, actor as A);
        this.actor = actor as A;
        actor.size = person.size;
        actor.mesh.scale.setScalar(person.size);
        actor.ahead = (seconds, out) => lookAhead(this.actor, seconds, out);
    }

    /** Call this before each step. */
    remember(): void {
        copyMovement(this.person, this.before);
    }

    /** Puts the body where they are this share of the way through the latest step. */
    show(share: number): void {
        const { actor, before, person } = this;
        if (abs(person.x - before.x) + abs(person.z - before.z) > PUT_ELSEWHERE) { this.remember(); }
        actor.x = lerp(before.x, person.x, share);
        actor.z = lerp(before.z, person.z, share);
        actor.head = betweenAngles(before.head, person.head, share);
        actor.headTo = betweenAngles(before.headTo, person.headTo, share);
        actor.spin = lerp(before.spin, person.spin, share);
        actor.v = lerp(before.v, person.v, share);
        actor.pv = lerp(stepSpeed(before), stepSpeed(person), share);
        actor.wx = lerp(before.wx, person.wx, share);
        actor.wz = lerp(before.wz, person.wz, share);
        actor.rx = lerp(before.rx, person.rx, share);
        actor.rz = lerp(before.rz, person.rz, share);
        actor.kx = lerp(before.kx, person.kx, share);
        actor.kz = lerp(before.kz, person.kz, share);
        actor.stopsAt = person.stopsAt;
        actor.act = person.act;
        actor.gaze = person.gaze;
        actor.pointYaw = person.pointYaw;
        if (person.hit !== this.felt) {
            this.felt = person.hit;
            actor.hit = person.hit;
        }
        const { mesh, motion } = actor;
        mesh.position.set(actor.x, 0, actor.z);
        // moving their body turns it, but nobody has seen this one yet
        if (!motion) { mesh.rotation.y = actor.head; }
    }
}

export class PlayerFigure extends Figure<Player, PlayerActor> {
    private speedBefore = 0;

    constructor(actor: Actor, player: Player, ground: Ground) {
        super(actor, player);
        this.actor.brisk = true;
        this.actor.runs = true;
        this.actor.speed = 0;
        this.actor.wish = player.wish;
        this.actor.ahead = (seconds, out) => lookAheadOfPlayer(this.actor, seconds, out, ground);
    }

    override remember(): void {
        super.remember();
        this.speedBefore = this.person.speed;
    }

    override show(share: number): void {
        super.show(share);
        const { actor, person } = this;
        actor.speed = lerp(this.speedBefore, person.speed, share);
        const { going, limit = Infinity, speed } = person.wish;
        actor.wish = person.wish;
        actor.heldUp = limit < speed;
        actor.vTo = going ? min(speed, limit) : 0;
    }
}
