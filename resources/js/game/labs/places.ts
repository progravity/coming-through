// The Places lab, /lab/places: every object in the park, one at a time, with someone beside it for scale. What it lists comes from
// places/catalog.ts, so a new object is here as soon as it's there.
import { InstancedMesh, Mesh } from 'three';
import { rollPlayer } from '../dress-crowd.ts';
import { COLLECTIONS } from '../places/catalog.ts';
import { makeShowcase, type Showcase } from '../places/showcase.ts';
import { findElement } from '../shared/element.ts';
import { clamp } from '../shared/math.ts';
import { rng } from '../shared/seeded-random.ts';
import type { Actor, ActorBody } from '../stage/actor.ts';
import { Address } from './address.ts';
import type { LabCamera, Room } from './camera.ts';
import { addSwitch, Lab, showRows } from './lab.ts';
import { COLORS, PLACES_ADDRESS, type PlaceShown } from './places-address.ts';

const { max, min } = Math;

/** How wide the camera sees, in degrees, and the farthest it can always be moved by hand. */
const FOV = 26;
const FARTHEST = 160;
/** The camera is this far to the side, up and in front, for each meter away. */
const ANGLE = { side: 0.42, up: 0.16, front: 0.89 };
/** How fast Turn turns an object, in radians a second. */
const TURN = 0.3;
/** Whoever stands beside it is turned a little toward it. */
const FACING = -0.35;
/** Beside anything reaching further than this, they stand in front of it instead. */
const WIDE = 9;

let turning = false;
let exhibit: Showcase | null = null;
let person: Actor | null = null;
/** Who stands beside everything, once they've been asked for. */
const PERSON = rollPlayer();
let body: Promise<ActorBody | null> | null = null;

const lab = new Lab({ move, aim });
const { buildPerson, cast, park, stage } = lab.engine;
const address = new Address<PlaceShown>(PLACES_ADDRESS, () => void show());

function move(dt: number): void {
    cast.time += dt;
    if (exhibit) {
        exhibit.move(cast.time);
        if (turning) { exhibit.group.rotation.y += dt * TURN; }
    }
    cast.show(dt, null);
}

/** Fits the object and the person beside it into the room, at an angle. */
function aim(camera: LabCamera, room: Room): void {
    if (!exhibit) { return; }
    const { max: most, min: least } = exhibit.box;
    const width = most.x - least.x + 1.6;
    const height = max(2, most.y - least.y);
    const depth = most.z - least.z;
    camera.fit(room, FOV);
    const distance = camera.distanceFor((width * 0.85 + depth * 0.4) * 1.12, height * 1.24) + depth * 0.45;
    const x = (most.x + least.x) / 2 + 0.3;
    const y = least.y + height * 0.47;
    camera.lookFrom([x + distance * ANGLE.side, y + distance * ANGLE.up, distance * ANGLE.front], [x, y, 0], max(FARTHEST, distance * 1.2));
}

/** Shows what the address says. */
async function show(): Promise<void> {
    const wanted = lab.begin();
    showList();
    // the first time, the person is built, and the tiles are painted meanwhile
    if (!person) {
        lab.tell('Building');
        body ??= buildPerson({ recipe: PERSON, close: true, simpler: false });
        await lab.pause();
        park.prepare();
        const built = await body;
        if (!wanted()) { return; }
        person ??= addPerson(built!);
    }
    clear();
    const { object, colors } = address.shown;
    exhibit = makeShowcase(object, colors, park.prepare());
    exhibit.move(cast.time);
    stage.studio.add(exhibit.group);
    standBeside(person, exhibit);
    lab.fit(true);
    lab.tell('');
}

/** Takes the object away and frees what it had on the graphics chip. */
function clear(): void {
    if (!exhibit) { return; }
    stage.studio.remove(exhibit.group);
    exhibit.group.traverse((part) => {
        if (part instanceof Mesh) { part.geometry.dispose(); }
        if (part instanceof InstancedMesh) { part.dispose(); }
    });
    exhibit = null;
}

function addPerson(body: ActorBody): Actor {
    const actor = lab.add(body, rng(PERSON.seed + 3));
    actor.head = FACING;
    actor.mesh.rotation.y = FACING;
    return actor;
}

function standBeside({ mesh }: Actor, { box: { max: most } }: Showcase): void {
    if (most.x > WIDE) {
        mesh.position.set(min(most.x * 0.55, WIDE), 0, most.z + 1.2);
    } else {
        mesh.position.set(most.x + 0.75, 0, clamp(most.z - 0.2, 0, 1.6));
    }
    stage.lightAround(mesh.position.x, mesh.position.z, 1.8);
}

function showList(): void {
    const { shown } = address;
    showRows(findElement('objects'), COLLECTIONS.map(({ title, objects }) => ({
        title,
        choices: Object.entries(objects).map(([object, { name }]) => ({
            key: object,
            name,
            chosen: object === shown.object,
            choose: () => address.go({ ...address.shown, object }),
        })),
    })));
}

addSwitch('turn', turning, (on) => { turning = on; });
findElement('new-colors').addEventListener('click', () => {
    const { object, colors } = address.shown;
    address.go({ object, colors: colors < COLORS.most ? colors + 1 : COLORS.least });
});

stage.show('studio');
void lab.open(show, { address, exhibit: () => exhibit });
