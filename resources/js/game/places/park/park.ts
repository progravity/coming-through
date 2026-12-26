// The park: builds it once, then keeps the repeating stretch around wherever the crowd is. Only what can be seen moves.
import { BufferAttribute, type BufferGeometry, Group, type Mesh, type Object3D, type Texture } from 'three';
import { rng } from '../../shared/seeded-random.ts';
import type { SeeThrough } from '../../shared/see-through.ts';
import { RIDES, type RideName } from '../catalog.ts';
import { type Levels, makeLevels } from '../levels.ts';
import { makeParkMaterials, type ParkMaterials } from '../materials.ts';
import { makeMovingCopies } from '../moving-copies.ts';
import { ShapeKit } from '../shape-kit.ts';
import { makeSpinner } from '../spinner.ts';
import { type NewCanvas, TileTexture } from '../tiles/tile-texture.ts';
import { makeGround, makeHills, makeSky } from './backdrop.ts';
import { FAR_RIDES, LOTS, NEAR_RIDES, type RideSpot } from './layout.ts';
import { setOutPark, type SpinnerSpot } from './set-out.ts';
import { type PlacedObject, type SectionShapes, Site } from './site.ts';
import { facingPath, FAR_STRETCH, SECTION, SECTIONS, STRETCH } from './stretch.ts';
import { Walkable } from './walkable.ts';

const { abs, max, round, sin } = Math;

/** What the park needs from the page. */
export interface ParkStudio {
    newCanvas: NewCanvas;
    /** The steps light falls in; see shared/cel-ramp.ts. */
    ramp: Texture;
    seeThrough: SeeThrough;
}

/** How far away things change, in meters along the path. */
const DISTANCES = {
    section: { full: 15, seen: 74 },
    ride: { full: 30, seen: 75 },
    farRide: { seen: 170 },
    shadow: 46,
};

/** The ground moves with the camera in steps this long, which both its patterns fit into: paving of 4 meters and grass of 5. */
const GROUND_STEP = 20;

/** One stretch of triangles, drawn whole or without what reduced scenery leaves out. */
interface Corners {
    geometry: BufferGeometry;
    all: BufferAttribute;
    reduced: BufferAttribute | null;
    optional: [number, number][];
}

interface Section {
    levels: Levels;
    z: number;
    corners: Corners[];
}

/** A ride, or the part of a cart that spins. */
interface Mover {
    object: Object3D;
    /** Rides near the path have more than one level, and a shadow. */
    levels: Levels | null;
    x: number;
    y: number;
    z: number;
    far: boolean;
    floats: boolean;
    move(time: number): void;
}

interface Backdrop {
    ground: Mesh;
    hills: Mesh[];
    sky: Group;
}

/** What to call while it's built. */
export interface BuildCalls {
    onPlaced?(object: PlacedObject): void;
    progress?(share: number): void;
}

/** Building the park is this many steps, with a moment for the page after each. */
const STEPS = LOTS.length + SECTIONS * 2 + NEAR_RIDES.length + FAR_RIDES.length + 4;

const nextMoment = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });

export class Park {
    readonly group = new Group();
    /** Where people can go. Empty until the park is built. */
    readonly walkable = new Walkable();
    readonly tiles: TileTexture;
    private readonly studio: ParkStudio;
    private materials: ParkMaterials | null = null;
    private sections: Section[] = [];
    private movers: Mover[] = [];
    /** Set once everything is built. */
    private backdrop: Backdrop | null = null;
    /** Building it, or having built it. */
    private building: Promise<void> | null = null;
    private tell: (message: string) => void = () => {};
    private progress: (share: number) => void = () => {};
    /** How many of the steps of building it are done. */
    private steps = 0;
    private shadows = true;
    private reduced = false;
    /** With reduced scenery, the time that rides stopped at. */
    private stoppedAt: number | null = null;

    /** `tileSize` is how many pixels across each painted tile is. */
    constructor(studio: ParkStudio, tileSize: number) {
        this.studio = studio;
        this.tiles = new TileTexture(studio.newCanvas, tileSize);
    }

    /** What everything is drawn with. Paints the tiles the first time. */
    prepare(): ParkMaterials {
        if (!this.materials) {
            this.tiles.paint();
            this.materials = makeParkMaterials(this.tiles, this.studio.ramp, this.studio.seeThrough);
            this.materials.shadow.visible = this.shadows;
        }
        return this.materials;
    }

    /**
     * Builds the park once, however often it's asked for, and even if it's asked again before it's finished. `tell` is told what
     * is being built, and an empty message at the end, and `progress` how much is done, from 0 to 1. Whoever asked last gets them.
     */
    build(tell: (message: string) => void, { onPlaced, progress = () => {} }: BuildCalls = {}): Promise<void> {
        this.tell = tell;
        this.progress = progress;
        progress(this.steps / STEPS);
        this.building ??= this.buildAll(onPlaced);
        return this.building;
    }

    private async buildAll(onPlaced?: (object: PlacedObject) => void): Promise<void> {
        const materials = this.prepare();
        const pause = () => {
            this.steps++;
            this.progress(this.steps / STEPS);
            return nextMoment();
        };
        const say = (message: string) => {
            this.tell(message);
            return pause();
        };
        const site = new Site(this.walkable, onPlaced);
        const spinners = await setOutPark(site, { say, pause });
        for (const spot of spinners) { this.addSpinner(spot, materials); }
        for (const shapes of site.sections) {
            this.addSection(shapes, materials);
            await pause();
        }
        await say('Starting the rides');
        const shapeOf = rideShapes();
        for (const spot of NEAR_RIDES) {
            this.addRide(spot, false, shapeOf, materials);
            await pause();
        }
        for (const spot of FAR_RIDES) {
            this.addRide(spot, true, shapeOf, materials);
            await pause();
        }
        const ground = makeGround(materials.ground);
        const hills = makeHills(materials.far);
        const sky = makeSky();
        this.group.add(ground, ...hills, sky);
        this.backdrop = { ground, hills, sky };
        this.applyScenery();
        this.tell('');
    }

    /** Moves everything on to a time in seconds, with the crowd's middle at `middle` along z. */
    move(time: number, middle: number, camera: { position: { x: number; z: number } }): void {
        if (!this.backdrop) { return; }
        const { x, z } = camera.position;
        for (const section of this.sections) { moveSection(section, middle, z); }
        for (const mover of this.movers) { this.moveMover(mover, time, middle, z); }
        const { ground, hills, sky } = this.backdrop;
        ground.position.z = GROUND_STEP * round(z / GROUND_STEP);
        for (const hill of hills) { hill.position.z = FAR_STRETCH * round(z / FAR_STRETCH); }
        sky.position.set(x, 0, z);
    }

    // The graphics options. None of them changes where anything is.

    /** Leaves out the farthest trees and rides, and stops the other rides. */
    setScenery(reduced: boolean): void {
        if (this.reduced === reduced) { return; }
        this.reduced = reduced;
        this.stoppedAt = null;
        this.applyScenery();
    }

    /** Shows or hides the shadows on the ground. */
    setShadows(on: boolean): void {
        this.shadows = on;
        if (this.materials) {
            this.materials.shadow.visible = on;
        }
    }

    /** Repaints the tiles at another size, in pixels across each. */
    setTiles(size: number): void {
        this.tiles.resize(size);
    }

    private addSpinner({ spinner, side, along, x }: SpinnerSpot, { near }: ParkMaterials): void {
        const mesh = makeSpinner(spinner, near);
        this.group.add(mesh);
        this.movers.push({
            object: mesh,
            levels: null,
            x,
            y: spinner.y,
            z: -along,
            far: false,
            floats: false,
            move(time) {
                mesh.rotation.set(0, facingPath(side), 0);
                mesh.rotateZ(-time * spinner.speed);
            },
        });
    }

    private addSection({ full, simple, z, optional }: SectionShapes, { near, shadow }: ParkMaterials): void {
        if (full.empty) { return; }
        const levels = makeLevels(full.toGeometry(), { material: near, simple: simple.toGeometry(), shadow });
        const corners = (mesh: Mesh, ranges: [number, number][]): Corners => ({ geometry: mesh.geometry, all: mesh.geometry.index!, reduced: null, optional: ranges });
        this.sections.push({
            levels,
            z,
            corners: [
                corners(levels.full, optional.map((ranges) => ranges.full)),
                corners(levels.simple!, optional.map((ranges) => ranges.simple)),
            ],
        });
        this.group.add(levels.group);
    }

    private addRide({ side, along, out, ride: name, turn = 0, up = 0 }: RideSpot, far: boolean, shapeOf: RideShapes, materials: ParkMaterials): void {
        const ride = RIDES[name];
        const levels = far
            ? makeLevels(shapeOf(name, true), { material: materials.far })
            : makeLevels(shapeOf(name, false), { material: materials.near, simple: shapeOf(name, true), shadow: materials.shadow });
        const moving = (ride.moving ?? []).map((part) => makeMovingCopies(part, far
            ? { material: materials.far, simple: 'all' }
            : { material: materials.near, shadow: materials.shadow, simple: 'shadow' }));
        for (const { meshes } of moving) { levels.group.add(...meshes); }
        levels.group.rotation.y = turn;
        levels.group.position.set(side * out, up, 0);
        this.group.add(levels.group);
        this.movers.push({
            object: levels.group,
            levels,
            x: side * out,
            y: up,
            z: -along,
            far,
            floats: !!ride.floats,
            // each ride starts at its own moment, so two of a kind don't match
            move: (time) => moving.forEach(({ move }) => move(time + along)),
        });
    }

    private moveMover(mover: Mover, time: number, middle: number, cameraZ: number): void {
        const { object, levels, x, y, z, far, floats } = mover;
        const repeat = far ? FAR_STRETCH : STRETCH;
        const drift = floats ? sin(time * 0.25 + z) * 1.6 : 0;
        object.position.set(x, y + drift, z + repeat * round((middle - z) / repeat));
        const distance = abs(object.position.z - cameraZ);
        const farthest = this.reduced ? 0 : DISTANCES.farRide.seen;
        object.visible = distance < (far ? farthest : DISTANCES.ride.seen);
        if (!object.visible) { return; }
        if (this.reduced && levels) {
            this.stoppedAt ??= time;
            mover.move(this.stoppedAt);
        } else {
            mover.move(time);
        }
        if (levels?.simple && levels.shadow) {
            const near = distance < DISTANCES.ride.full;
            levels.full.visible = near;
            levels.simple.visible = !near;
            levels.shadow.visible = distance < DISTANCES.shadow;
        }
    }

    private applyScenery(): void {
        for (const { corners } of this.sections) {
            for (const level of corners) {
                if (this.reduced) {
                    level.reduced ??= withoutCorners(level.all, level.optional);
                }
                level.geometry.setIndex(this.reduced ? level.reduced : level.all);
            }
        }
    }
}

function moveSection({ levels, z }: Section, middle: number, cameraZ: number): void {
    const { group, full, simple, shadow } = levels;
    group.position.z = z + STRETCH * round((middle - z) / STRETCH);
    const distance = max(0, abs(group.position.z - cameraZ) - SECTION / 2);
    const near = distance < DISTANCES.section.full;
    full.visible = near;
    simple!.visible = !near && distance < DISTANCES.section.seen;
    shadow!.visible = distance < DISTANCES.shadow;
}

const withoutCorners = (all: BufferAttribute, ranges: [number, number][]): BufferAttribute => {
    const kept = all.array.filter((_, i) => !ranges.some(([from, to]) => i >= from && i < to));
    return new BufferAttribute(kept, 1);
};

type RideShapes = (name: RideName, simple: boolean) => BufferGeometry;

/** Builds each version of each ride once, however many of them there are. */
function rideShapes(): RideShapes {
    const built = new Map<string, BufferGeometry>();
    return (name, simple) => {
        const key = `${name} ${simple}`;
        let geometry = built.get(key);
        if (!geometry) {
            const kit = new ShapeKit(simple);
            RIDES[name].build(kit, rng(3));
            geometry = kit.toGeometry();
            built.set(key, geometry);
        }
        return geometry;
    };
}
