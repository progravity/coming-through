// Which way the camera faces, and what it follows. It sits behind the player, and only swings round when they really change
// direction. This is part of what happens, not only of how it's shown: "forward" is wherever it faces, and the crowd is kept
// around where it looks. stage/player-camera.ts puts the real camera there.
import { atan2, cos, exp, hypot, wrapAngle } from '../core/dmath.ts';
import { smoothstep } from '../shared/math.ts';
import type { Player } from './player.ts';
import { FOLLOW, START } from './tuning.ts';

const { abs, sign } = Math;

export class PlayerView {
    yaw = START.heading;
    /** How far it swung round by itself in the latest step. */
    swung = 0;
    /** How far it has been dragged up or down. */
    pitch = 0;
    /** The place it follows. */
    x = 0;
    z = 0;
    /** How hard it's shaking from a bump, in meters. */
    shake = 0;

    reset(): void {
        this.yaw = START.heading;
        this.swung = 0;
        this.pitch = 0;
        this.x = START.x;
        this.z = START.z;
        this.shake = 0;
    }

    /** Goes along with the player. It stays where it's dragged for as long as it is. */
    follow({ x, z, wx, wz }: Player, dt: number, dragged: boolean): void {
        this.swung = 0;
        const off = hypot(wx, wz) > FOLLOW.from ? wrapAngle(atan2(wx, wz) - this.yaw) : 0;
        if (!dragged) {
            const swing = FOLLOW.swing * smoothstep(FOLLOW.startAt, FOLLOW.fullAt, abs(off)) * (1 - smoothstep(FOLLOW.lessFrom, FOLLOW.noneAt, abs(off)));
            this.swung = sign(off) * swing * dt;
            this.yaw = wrapAngle(this.yaw + this.swung);
        }
        const ease = 1 - exp(-dt * FOLLOW.ease);
        this.x += (x - this.x) * ease;
        this.z += (z - this.z) * ease;
        this.shake *= exp(-dt * FOLLOW.shakeFade);
    }

    /** Where along the path the crowd should be centered: ahead of the player, where they're looking. */
    crowdCenter({ z }: Player): number {
        return z + cos(this.yaw) * FOLLOW.crowdAhead;
    }
}
