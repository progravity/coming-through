// The player as the game shows them, with nobody else around: moved by the player's own rules, a step at a time, and shown the way
// stage/figure.ts does. For tests of how their body answers what the rules decide.
import { Vector3 } from 'three';
import { StepClock } from '../../../resources/js/game/core/time.ts';
import type { BodyTypeName } from '../../../resources/js/game/people/body-types.ts';
import type { Motion } from '../../../resources/js/game/people/movement/motion.ts';
import { rollPerson } from '../../../resources/js/game/people/recipe.ts';
import { type BoneName, BONE_INDEX } from '../../../resources/js/game/people/skeleton.ts';
import type { Ground } from '../../../resources/js/game/player/obstacles.ts';
import { rng } from '../../../resources/js/game/shared/seeded-random.ts';
import type { Actor } from '../../../resources/js/game/stage/actor.ts';
import { PlayerFigure } from '../../../resources/js/game/stage/figure.ts';
import { openGround, Walk } from '../crowd/walk.ts';
import { moves } from './moves.ts';

const PLAYER_SEED = 23;

export class Played extends Walk {
    readonly actor: Actor;
    /** Seconds between frames. */
    readonly every: number;
    private readonly figure: PlayerFigure;
    private readonly clock = new StepClock();
    private readonly random = rng(2);
    private shown = 0;

    constructor({ type = 'average', ground = openGround, every = 1 / 60 }: { type?: BodyTypeName; ground?: Ground; every?: number } = {}) {
        super(ground);
        this.every = every;
        const walker = moves.make(rollPerson(PLAYER_SEED, { type }), rng(PLAYER_SEED + 1));
        this.actor = { ...walker, random: this.random, x: 0, z: 0, seen: true, wait: 0 } as Actor;
        this.figure = new PlayerFigure(this.actor, this.player, ground);
    }

    /** One frame: does whatever steps are due, and shows where that leaves them. `before` is called before each step. */
    frame(before?: () => void): Motion {
        const { actor, clock, figure, random } = this;
        for (let steps = clock.advance(this.every); steps > 0; steps--) {
            before?.();
            figure.remember();
            this.step();
        }
        this.shown += clock.passed;
        figure.show(clock.share);
        if (actor.motion) {
            moves.pose(actor, clock.passed, this.shown, random);
        } else {
            moves.runUp(actor, this.shown, random);
        }
        actor.mesh.updateMatrixWorld(true);
        actor.bones[0].updateMatrixWorld(true);
        return actor.motion!;
    }

    frames(seconds: number, each?: (motion: Motion, i: number) => void): void {
        for (let i = 0; i < seconds / this.every; i++) {
            const motion = this.frame();
            each?.(motion, i);
        }
    }

    /** Where a bone's joint is in the park. */
    joint(name: BoneName): Vector3 {
        const { bones, mesh } = this.actor;
        return new Vector3().setFromMatrixPosition(bones[BONE_INDEX[name]].matrixWorld).applyMatrix4(mesh.matrixWorld);
    }
}
