// Puts the camera behind the player, where player/view.ts says it faces, and lets it see them through whatever is in the way.
import { Vector3 } from 'three';
import type { PlayerView } from '../player/view.ts';
import { lerp } from '../shared/math.ts';
import type { SeeThrough } from '../shared/see-through.ts';
import type { Actor } from './actor.ts';
import type { Stage } from './stage.ts';

const { cos, max, sin } = Math;

/** How wide it sees, in degrees, and how far behind it stays before pulling back for speed. Tall screens, such as phones, see less to the sides. */
export const WIDE = { fov: 40, behind: 4.5 };
export const TALL = { fov: 46, behind: 5.6 };
export const TALL_SCREEN = 0.8;
/** How high it is, and how much dragging it moves that. */
export const HEIGHT = { usual: 2.45, dragged: 2.2, least: 0.9 };
/** It looks at a spot this far ahead of the player and this high. */
export const TARGET = { ahead: 2.2, height: 1.12 };
/** How quickly it shakes, to the side and up and down. */
const SHAKING = { across: 61, up: 47 };
/** The part of the player that has to stay in sight. */
const PLAYER_MIDDLE = 0.98;

export class PlayerCamera {
    private readonly stage: Stage;
    private readonly seeThrough: SeeThrough;
    private readonly middle = new Vector3();
    /** The view before the latest step, and between the two as it's shown. */
    private readonly before = { x: 0, z: 0, back: 0, shake: 0 };
    private readonly shown = { x: 0, z: 0, back: 0, shake: 0, yaw: 0, pitch: 0 };

    constructor(stage: Stage, seeThrough: SeeThrough) {
        this.stage = stage;
        this.seeThrough = seeThrough;
    }

    /** Call this before each step. */
    remember({ x, z, back, shake }: PlayerView): void {
        this.before.x = x;
        this.before.z = z;
        this.before.back = back;
        this.before.shake = shake;
    }

    /** Goes this share of the way through the latest step. Being dragged shows at once, since that isn't part of any step. */
    show(view: PlayerView, share: number): void {
        const { before, shown } = this;
        shown.x = lerp(before.x, view.x, share);
        shown.z = lerp(before.z, view.z, share);
        shown.back = lerp(before.back, view.back, share);
        shown.shake = lerp(before.shake, view.shake, share);
        shown.yaw = view.yaw - view.swung * (1 - share);
        shown.pitch = view.pitch;
    }

    aim(player: Actor, time: number, shakes: boolean): void {
        const { camera } = this.stage;
        const { back, pitch, x: atX, yaw, z: atZ } = this.shown;
        const shake = shakes ? this.shown.shake : 0;
        const { fov, behind: usual } = camera.aspect < TALL_SCREEN ? TALL : WIDE;
        const behind = usual + back;
        const x = sin(yaw);
        const z = cos(yaw);
        camera.clearViewOffset();
        if (camera.fov !== fov) {
            camera.fov = fov;
            camera.updateProjectionMatrix();
        }
        const height = max(HEIGHT.least, HEIGHT.usual + pitch * HEIGHT.dragged);
        camera.position.set(
            atX - x * behind + shake * sin(time * SHAKING.across),
            height + shake * sin(time * SHAKING.up),
            atZ - z * behind,
        );
        camera.lookAt(atX + x * TARGET.ahead, TARGET.height, atZ + z * TARGET.ahead);
        camera.updateMatrixWorld();
        const middle = this.middle.set(player.x, PLAYER_MIDDLE * player.size, player.z).applyMatrix4(camera.matrixWorldInverse);
        this.seeThrough.value.set(-middle.x, -middle.y, -middle.z, 1);
    }

    /** Nobody is playing, so nothing is in the way. */
    stop(): void {
        this.seeThrough.value.w = 0;
    }
}
