// Puts the camera behind the player, where player/view.ts says it faces, and lets it see them through whatever is in the way.
import { Vector3 } from 'three';
import type { PlayerView } from '../player/view.ts';
import type { SeeThrough } from '../shared/see-through.ts';
import type { PlayerActor } from './actor.ts';
import type { Stage } from './stage.ts';

const { cos, max, sin } = Math;

/** How wide it sees, in degrees, and how far behind it stays. Tall screens, such as phones, see less to the sides. */
const WIDE = { fov: 40, behind: 4.5 };
const TALL = { fov: 46, behind: 5.6 };
const TALL_SCREEN = 0.8;
/** How high it is, and how much dragging it moves that. */
const HEIGHT = { usual: 2.45, dragged: 2.2, least: 0.9 };
/** It looks at a spot this far ahead of the player and this high. */
const TARGET = { ahead: 2.2, height: 1.12 };
/** How quickly it shakes, to the side and up and down. */
const SHAKING = { across: 61, up: 47 };
/** The part of the player that has to stay in sight. */
const PLAYER_MIDDLE = 0.98;

export class PlayerCamera {
    private readonly stage: Stage;
    private readonly seeThrough: SeeThrough;
    private readonly middle = new Vector3();

    constructor(stage: Stage, seeThrough: SeeThrough) {
        this.stage = stage;
        this.seeThrough = seeThrough;
    }

    aim(view: PlayerView, player: PlayerActor, time: number, shake: number): void {
        const { camera } = this.stage;
        const { fov, behind } = camera.aspect < TALL_SCREEN ? TALL : WIDE;
        const x = sin(view.yaw);
        const z = cos(view.yaw);
        camera.clearViewOffset();
        if (camera.fov !== fov) {
            camera.fov = fov;
            camera.updateProjectionMatrix();
        }
        const height = max(HEIGHT.least, HEIGHT.usual + view.pitch * HEIGHT.dragged);
        camera.position.set(
            view.x - x * behind + shake * sin(time * SHAKING.across),
            height + shake * sin(time * SHAKING.up),
            view.z - z * behind,
        );
        camera.lookAt(view.x + x * TARGET.ahead, TARGET.height, view.z + z * TARGET.ahead);
        camera.updateMatrixWorld();
        const middle = this.middle.set(player.x, PLAYER_MIDDLE * player.size, player.z).applyMatrix4(camera.matrixWorldInverse);
        this.seeThrough.value.set(-middle.x, -middle.y, -middle.z, 1);
    }

    /** Nobody is playing, so nothing is in the way. */
    stop(): void {
        this.seeThrough.value.w = 0;
    }
}
