// Where a lab's camera goes. The view fills the page, and what's shown is fitted into the room its controls leave free.
import { Spherical, Vector3 } from 'three';
import type { Stage } from '../stage/stage.ts';

const { max, PI, tan } = Math;

/** The part of the page that no control covers, in pixels. */
export interface Room {
    x: number;
    y: number;
    width: number;
    height: number;
}

type Point = [number, number, number];

/** How far one press of an arrow key turns the camera, in radians, and how much closer + brings it. */
const KEY = { turn: 0.12, closer: 0.88 };

export class LabCamera {
    /** How high the camera sees at a distance of 1, and how wide, within the room. */
    private seen = { width: 1, height: 1 };
    private readonly stage: Stage;

    constructor(stage: Stage) {
        this.stage = stage;
    }

    /** Fits the camera to the page. `fov` is how wide it sees, in degrees, and always has to be said: it's what distances go by. */
    fit(room: Room, fov: number): void {
        const { camera, viewport: { clientWidth: width, clientHeight: height } } = this.stage;
        camera.aspect = width / height;
        camera.fov = fov;
        // the middle of the picture goes to the middle of the room
        camera.setViewOffset(width, height, width / 2 - (room.x + room.width / 2), height / 2 - (room.y + room.height / 2), width, height);
        const tall = 2 * tan(fov * PI / 360);
        this.seen = { width: tall * camera.aspect * room.width / width, height: tall * room.height / height };
    }

    /** From how far away something this large, in meters, fills the room. */
    distanceFor(width: number, height: number): number {
        return max(width / this.seen.width, height / this.seen.height);
    }

    /** Puts the camera somewhere, whatever it was doing before. */
    lookFrom(position: Point, target: Point, farthest: number): void {
        const { controls } = this.stage;
        controls.maxDistance = farthest;
        // the last turn by hand would otherwise go on from here
        controls.enableDamping = false;
        controls.update();
        controls.enableDamping = true;
        this.stage.lookFrom(position, target);
    }

    /** Lets the arrow keys, + and - do what dragging and the wheel do, while the view has the focus. */
    listenToKeys(view: HTMLElement): void {
        const turns: Record<string, [across: number, up: number, distance: number]> = {
            ArrowLeft: [-KEY.turn, 0, 1],
            ArrowRight: [KEY.turn, 0, 1],
            ArrowUp: [0, -KEY.turn, 1],
            ArrowDown: [0, KEY.turn, 1],
            '+': [0, 0, KEY.closer],
            '=': [0, 0, KEY.closer],
            '-': [0, 0, 1 / KEY.closer],
        };
        const from = new Vector3();
        const around = new Spherical();
        view.addEventListener('keydown', (event) => {
            if (!Object.hasOwn(turns, event.key) || event.metaKey || event.ctrlKey || event.altKey) { return; }
            const [across, up, distance] = turns[event.key];
            const { camera, controls } = this.stage;
            event.preventDefault();
            around.setFromVector3(from.copy(camera.position).sub(controls.target));
            around.theta += across;
            around.phi += up;
            around.radius *= distance;
            around.makeSafe();
            // the controls keep it within their own limits
            camera.position.copy(controls.target).add(from.setFromSpherical(around));
            controls.update();
        });
    }
}
