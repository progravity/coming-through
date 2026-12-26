// The player with nobody around, on ground made up for a test: open in every direction unless it says otherwise.
import { SIM_DT } from '../../../resources/js/game/core/time.ts';
import { Crowd } from '../../../resources/js/game/crowd/crowd.ts';
import { makeStreams } from '../../../resources/js/game/core/rng.ts';
import type { PlayerAnnouncements } from '../../../resources/js/game/player/announcements.ts';
import { Input } from '../../../resources/js/game/player/input.ts';
import type { Ground } from '../../../resources/js/game/player/obstacles.ts';
import { makePlayer, type Player } from '../../../resources/js/game/player/player.ts';
import { stepPlayer } from '../../../resources/js/game/player/player-step.ts';
import { SPEED } from '../../../resources/js/game/player/tuning.ts';
import { PlayerView } from '../../../resources/js/game/player/view.ts';
import { Announcer } from '../../../resources/js/game/shared/announcer.ts';
import { dress } from './scene.ts';

const { atan2, cos, max, min, PI, round, sin } = Math;

/** Straight on along the path, where the camera faces to begin with. */
export const AHEAD = PI;

/** The turn from one direction to another, the short way round. */
export const turned = (from: number, to: number): number => atan2(sin(to - from), cos(to - from));

export const openGround: Ground = { open: () => true, solidsNear() {} };

const [body] = dress(1);
const LONGEST = 10;

export class Walk {
    readonly input = new Input();
    readonly view = new PlayerView();
    readonly announcer = new Announcer<PlayerAnnouncements>();
    readonly player: Player;
    readonly crowd: Crowd;
    private readonly ground: Ground;
    private steps = 0;

    constructor(ground: Ground = openGround) {
        this.ground = ground;
        this.crowd = new Crowd(ground);
        const walker = { body: { ...body, bp: body.bp } as unknown as Player['body'], style: {} as Player['style'] };
        this.player = makePlayer(walker, makeStreams(1).behavior);
        this.view.reset();
    }

    /** Going at a speed already, with the momentum for it. */
    at(speed: number, x = 0, z = 0, head = AHEAD): this {
        Object.assign(this.player, { x, z, head, speed, made: speed, momentum: min(SPEED.top - SPEED.starting, max(0, speed - SPEED.starting)) });
        Object.assign(this.view, { x, z });
        return this;
    }

    /** Which way they're really traveling. */
    get course(): number {
        const { head, speed, wx, wz } = this.player;
        return speed && (wx || wz) ? atan2(wx, wz) : head;
    }

    press(...codes: string[]): void {
        this.input.keys.clear();
        for (const code of codes) { this.input.keys.add(code); }
    }

    /** Leans a thumb this far round to the right of straight up the screen. */
    lean(way: number, far = 1): void {
        this.input.thumb = { x: 0, y: 0, id: 1 };
        Object.assign(this.input.thumbLean, { x: sin(way) * far, y: cos(way) * far });
    }

    step(): void {
        const { announcer, crowd, ground, input, player, view } = this;
        this.steps++;
        stepPlayer(player, this.steps * SIM_DT, { announcer, crowd, ground, input, view, say() {} });
        view.follow(player, SIM_DT, false);
        announcer.tell();
    }

    go(seconds: number): void {
        for (let i = round(seconds / SIM_DT); i > 0; i--) { this.step(); }
    }

    /** Goes on until something is so, and returns the seconds that took. */
    until(isSo: () => boolean): number {
        for (let i = 1; i <= LONGEST / SIM_DT; i++) {
            this.step();
            if (isSo()) { return i * SIM_DT; }
        }
        return Infinity;
    }
}
