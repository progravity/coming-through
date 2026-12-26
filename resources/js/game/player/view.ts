// Which way the camera faces, and what it follows. It sits behind the player, and swings round when they really change
// direction. This is part of what happens, not only of how it's shown: "forward" is wherever it faces, and the crowd is kept
// around where it looks. stage/player-camera.ts puts the real camera there.
import { atan2, cos, exp, wrapAngle } from '../core/dmath.ts';
import { clamp, smoothstep } from '../shared/math.ts';
import type { Player } from './player.ts';
import { FOLLOW, SPEED, START } from './tuning.ts';

const { abs, max, sign } = Math;

export class PlayerView {
    yaw = START.heading;
    /** How far it swung round by itself in the latest step. */
    swung = 0;
    /** How far it has been dragged up or down. */
    pitch = 0;
    /** The place it follows, and how far it has pulled back from there for speed, in meters. */
    x = 0;
    z = 0;
    back = 0;
    /** How hard it's shaking from a bump, in meters. */
    shake = 0;
    /** The side of the camera they've been heading off to, and for how long. */
    private side = 0;
    private sideFor = 0;

    reset(): void {
        this.yaw = START.heading;
        this.pitch = 0;
        this.x = START.x;
        this.z = START.z;
        this.back = 0;
        this.shake = 0;
        this.rest();
    }

    /** Goes along with the player. It stays where it's dragged for as long as it is. */
    follow(player: Player, dt: number, dragged: boolean): void {
        const { x, z, speed, wx, wz } = player;
        if (dragged || speed <= FOLLOW.from) {
            this.rest();
        } else {
            this.swing(wrapAngle(atan2(wx, wz) - this.yaw), dt);
        }
        const ease = 1 - exp(-dt * FOLLOW.ease);
        this.x += (x - this.x) * ease;
        this.z += (z - this.z) * ease;
        const quick = clamp((speed - SPEED.starting) / max(SPEED.top - SPEED.starting, 0.1));
        this.back += (quick * FOLLOW.pullBack - this.back) * (1 - exp(-dt * FOLLOW.pullEase));
        this.shake *= exp(-dt * FOLLOW.shakeFade);
    }

    /** Swings round behind them, once they've been off to one side for a moment. `off` is how far round they're going from where it faces. */
    private swing(off: number, dt: number): void {
        const far = abs(off);
        const side = far > FOLLOW.eitherWay && this.side ? this.side : sign(off);
        if (far < FOLLOW.behind || side !== this.side) { this.sideFor = 0; }
        this.side = side;
        this.sideFor += dt;
        this.swung = side * FOLLOW.swing * dt * smoothstep(FOLLOW.behind, FOLLOW.fullAt, far) * smoothstep(FOLLOW.waits, FOLLOW.fullAfter, this.sideFor);
        this.yaw = wrapAngle(this.yaw + this.swung);
    }

    private rest(): void {
        this.swung = 0;
        this.side = 0;
        this.sideFor = 0;
    }

    /** Where along the path the crowd should be centered: ahead of the player, where they're looking. */
    crowdCenter({ z }: Player): number {
        return z + cos(this.yaw) * FOLLOW.crowdAhead;
    }
}
