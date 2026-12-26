// Someone who moves as the player does, straight on or round a bend, for tests that measure how they look.
import { Vector3 } from 'three';
import type { BodyTypeName } from '../../../resources/js/game/people/body-types.ts';
import type { Motion } from '../../../resources/js/game/people/movement/motion.ts';
import type { Walker } from '../../../resources/js/game/people/movement/walker.ts';
import { rollPerson, type WalkName } from '../../../resources/js/game/people/recipe.ts';
import { type BoneName, BONE_INDEX } from '../../../resources/js/game/people/skeleton.ts';
import { type Random, rng } from '../../../resources/js/game/shared/seeded-random.ts';
import { moves } from './moves.ts';

const { cos, sin } = Math;

export class Mover {
    readonly walker: Walker;
    private readonly at = { x: 0, z: 0, head: 0 };
    private readonly random: Random = rng(2);
    private readonly frame: number;
    private time = 0;

    constructor(type: BodyTypeName, { frame = 1 / 60, walk, ...orders }: Partial<Walker> & { frame?: number; walk?: WalkName } = {}) {
        const { at } = this;
        this.frame = frame;
        this.walker = moves.make(rollPerson(5, { type, ...(walk && { walk }) }), rng(1));
        Object.assign(this.walker, { brisk: true, head: 0, headTo: 0, spin: 0, kx: 0, kz: 0, ...orders });
        this.walker.ahead = (seconds, out) => {
            const far = this.walker.v * seconds;
            return Object.assign(out, { x: sin(at.head) * far, z: cos(at.head) * far, h: at.head });
        };
    }

    step(speed: number, spin = 0): Motion {
        const { at, frame, random, walker } = this;
        at.head += spin * frame;
        at.x += sin(at.head) * speed * frame;
        at.z += cos(at.head) * speed * frame;
        this.time += frame;
        Object.assign(walker, { v: speed, head: at.head, headTo: at.head, spin });
        walker.mesh.position.set(at.x, 0, at.z);
        if (walker.motion) {
            moves.pose(walker, frame, this.time, random);
        } else {
            moves.runUp(walker, this.time, random);
        }
        walker.mesh.updateMatrixWorld(true);
        return walker.motion!;
    }

    go(speed: number, seconds: number): void {
        for (let i = 0; i < seconds / this.frame; i++) { this.step(speed); }
    }

    /** Where a bone's joint is. */
    joint(name: BoneName): Vector3 {
        return this.walker.bones[BONE_INDEX[name]].getWorldPosition(new Vector3());
    }
}
