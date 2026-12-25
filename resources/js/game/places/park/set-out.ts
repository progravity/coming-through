// Puts everything in layout.ts into the park. The order matters: things take the free places in turn, and draw their random
// numbers from one list.
import { TAU } from '../../shared/math.ts';
import { pick, type Random, rng } from '../../shared/seeded-random.ts';
import { RESTAURANT, SHOP } from '../buildings/building.ts';
import type { Spinner } from '../carts/cart.ts';
import { BUILDINGS, CARTS, FIXTURES, PLANTS, RIDES, type EdgeFixtureName, type PlantName } from '../catalog.ts';
import { threeCircles } from '../fixtures/fixture.ts';
import { buildRailing } from '../fixtures/railing.ts';
import { buildTable } from '../fixtures/table.ts';
import type { ParkObject } from '../park-object.ts';
import { Edge } from './edge.ts';
import { BENCHES, CART_SPOTS, CARTS_OUT, EDGE_SPOTS, FRONTS, LAMPS, LOTS, NEAR_RIDES, PATH_EDGE, PATIO, PLANTER_SPOTS, PLANTING, RAILINGS } from './layout.ts';
import type { Site } from './site.ts';
import { facingPath, shortest, type Side, SIDES, STRETCH } from './stretch.ts';

const { abs, ceil, floor, hypot, max } = Math;

/** Tells the player what's going on, and gives the page a moment to show it. */
export interface Progress {
    say(message: string): Promise<void>;
    pause(): Promise<void>;
}

/** A pinwheel or the like that turns above a cart. */
export interface SpinnerSpot {
    spinner: Spinner;
    side: Side;
    along: number;
    x: number;
}

const lots = LOTS.map(({ side, along, building: name }) => {
    const building = BUILDINGS[name];
    return { side, along, building, width: (building.kind === 'shop' ? SHOP : RESTAURANT).width };
});

const pickSeed = (random: Random, seeds: number): number => floor(random() * seeds);

/** Sets out the park, and gives back the parts of carts that spin. */
export async function setOutPark(site: Site, { say, pause }: Progress): Promise<SpinnerSpot[]> {
    const random = rng(21);
    await say('Building the shops');
    for (const lot of lots) {
        setOutLot(site, lot, random);
        await pause();
    }
    await say('Setting out the path');
    const spinners = setOutCarts(site);
    setOutRailings(site);
    setOutPatios(site);
    setOutEdge(site, random);
    await say('Planting trees');
    plant(site, random);
    return spinners;
}

function placeObject(site: Site, object: ParkObject, side: Side, along: number, x: number, turn: number, seed: number): void {
    site.place(object.name, { side, along, x, turn }, (kit) => object.build(kit, rng(seed)));
}

function setOutLot(site: Site, { side, along, building, width }: (typeof lots)[number], random: Random): void {
    const front = FRONTS[building.kind];
    placeObject(site, building, side, along, side * front, facingPath(side), 3);
    // paving from the path to the front
    const pavedFrom = PATH_EDGE - 0.1;
    const paved = front - pavedFrom;
    site.place('paving', { side, along, x: side * (pavedFrom + paved / 2), turn: 0 }, (kit) => {
        kit.box(paved, 0.02, width + 1.2, { color: '#ecdcc0', tile: 'pave', round: 0.004, skip: ['y-'] });
    });
    if (building.kind === 'restaurant') {
        for (const end of [-1, 1]) {
            const turn = random() * 3;
            // Nothing about these tables is random, but the numbers after this one depend on its being drawn.
            random();
            site.place(FIXTURES.table.name, { side, along: along + end * PATIO.tablesApart, x: side * PATIO.tablesOut, turn }, (kit) => {
                buildTable(kit, building.tables);
            });
        }
    }
}

function setOutCarts(site: Site): SpinnerSpot[] {
    const spinners: SpinnerSpot[] = [];
    for (const { side, along, cart: name } of CART_SPOTS) {
        const cart = CARTS[name];
        const x = side * CARTS_OUT;
        placeObject(site, cart, side, along, x, facingPath(side), 5);
        for (const part of threeCircles(CARTS_OUT, 0.72)) {
            site.walkable.addSolid(side * part.out, along + part.along, part.radius);
        }
        if (cart.spinner) {
            spinners.push({ spinner: cart.spinner, side, along, x: x - side * cart.spinner.z });
        }
    }
    return spinners;
}

function placeRailing(site: Site, side: Side, along: number, x: number, length: number, turn: number): void {
    const whole = length > 3 ? 4 : 2;
    site.place(FIXTURES.rail.name, { side, along, x, turn }, (kit) => {
        // stretched to fit
        kit.at([0, 0, 0], () => buildRailing(kit, whole), { scale: [length / whole, 1, 1] });
    });
}

/** Railings from the end of each building to the start of the next. */
function setOutRailings(site: Site): void {
    for (const side of SIDES) {
        const built = lots.filter((lot) => lot.side === side)
            .map(({ along, width }) => ({ start: along - width / 2 - 0.4, end: along + width / 2 + 0.4 }))
            .sort((a, b) => a.start - b.start);
        built.forEach(({ end }, i) => {
            const last = i === built.length - 1;
            const gap = built[(i + 1) % built.length].start + (last ? STRETCH : 0) - end;
            const count = max(1, ceil(gap / RAILINGS.longest));
            const length = gap / count;
            for (let k = 0; k < count; k++) {
                placeRailing(site, side, end + length * (k + 0.5), side * RAILINGS.out, length, facingPath(side));
            }
        });
    }
}

function setOutPatios(site: Site): void {
    for (const { side, along, building, width } of lots) {
        if (building.kind === 'shop') { continue; }
        site.walkable.addPatio(side, along, width / 2 + 0.15);
        for (const end of [-1, 1]) {
            placeRailing(site, side, along + end * (width / 2 + 0.4), side * PATIO.railingsOut, PATIO.railingLength, 0);
            site.walkable.addSolid(side * PATIO.tablesOut, along + end * PATIO.tablesApart, PATIO.tableRadius);
            // shrubs and awning poles beside the door
            site.walkable.addSolid(side * 8.0, along + end * 1.2, 0.3);
        }
    }
}

/** Lamps, signs, benches, trash cans and planters. */
function setOutEdge(site: Site, random: Random): void {
    const edge = new Edge();
    for (const { side, along } of CART_SPOTS) { edge.keep(side, { along, room: 1.55 }); }
    for (const { side, along, building } of lots) {
        const isShop = building.kind === 'shop';
        edge.keep(side, { along: along - side * building.door, room: isShop ? 0.85 : 1.0 });
        if (isShop) {
            // never a lamp under an awning
            edge.keep(side, { along, room: 3.75, lampsOnly: true });
        }
    }

    // lamps go first, since they need clear air above
    const { lamp } = FIXTURES;
    for (const side of SIDES) {
        for (let i = 0; i < LAMPS.count; i++) {
            const along = edge.claim(side, LAMPS.first[side] + i * LAMPS.apart, lamp.room);
            if (along === null) { continue; }
            placeObject(site, lamp, side, along, side * lamp.out, Math.PI / 2, side + 2);
            addSolids(site, 'lamp', side, along, 0);
        }
    }
    edge.lampsAreUp();

    const setOut = (name: EdgeFixtureName, side: Side, wanted: number): number | null => {
        const fixture = FIXTURES[name];
        const along = edge.claim(side, wanted, fixture.room);
        if (along === null) { return null; }
        const further = shopClearance(side, along, fixture.room);
        placeObject(site, fixture, side, along, side * (fixture.out - further), facingPath(side), pickSeed(random, 99));
        addSolids(site, name, side, along, further);
        return along;
    };
    for (const { side, along, fixture } of EDGE_SPOTS) { setOut(fixture, side, along); }
    for (const side of SIDES) {
        for (let i = 0; i < BENCHES.count; i++) {
            const along = setOut('bench', side, BENCHES.first[side] + i * BENCHES.apart);
            if (along !== null && i % 2 === 0) {
                setOut('bin', side, along + BENCHES.binAlong);
            }
        }
    }
    for (const { side, along } of PLANTER_SPOTS) { setOut('planter', side, along); }
}

function addSolids(site: Site, name: EdgeFixtureName, side: Side, along: number, further: number): void {
    for (const part of FIXTURES[name].solid) {
        site.walkable.addSolid(side * (part.out - further), along + part.along, part.radius);
    }
}

/** How much further from a building things stand when they're in front of a shop. */
function shopClearance(side: Side, along: number, room: number): number {
    for (const lot of lots) {
        if (lot.side === side && lot.building.kind === 'shop' && abs(shortest(lot.along - along)) < 3.7 + room) {
            return lot.building.clearance;
        }
    }
    return 0;
}

/** Scatters trees, bushes and flower beds wherever there's room. */
function plant(site: Site, random: Random): void {
    const planted: { side: Side; along: number; out: number; radius: number }[] = [];
    const hasRoom = (side: Side, along: number, out: number, radius: number): boolean => {
        if (out < 6.4 + radius) { return false; }
        const inRide = NEAR_RIDES.some((spot) => spot.side === side && hypot(spot.out - out, shortest(spot.along - along)) < RIDES[spot.ride].radius + radius + 0.6);
        if (inRide) { return false; }
        const inBuilding = lots.some((lot) => {
            // how far back it goes, with its patio if it has one
            const back = 6.3 + (lot.building.kind === 'shop' ? 6 : 10.6);
            return lot.side === side && abs(shortest(lot.along - along)) < lot.width / 2 + radius + 0.75 && out < back + radius;
        });
        if (inBuilding) { return false; }
        return !planted.some((other) => other.side === side && hypot(other.out - out, shortest(other.along - along)) < other.radius + radius);
    };
    for (let i = 0; i < PLANTING.tries && planted.length < PLANTING.most; i++) {
        const side: Side = random() < 0.5 ? 1 : -1;
        const along = random() * STRETCH;
        const out = PLANTING.nearest + random() ** 1.5 * PLANTING.depth;
        const name: PlantName = pick(random, out < PLANTING.tallFrom ? PLANTING.near : PLANTING.far);
        const object = PLANTS[name];
        if (!hasRoom(side, along, out, object.radius)) { continue; }
        planted.push({ side, along, out, radius: object.radius });
        const turn = name === 'bed' ? facingPath(side) : random() * TAU;
        const seed = pickSeed(random, 9);
        const spot = { side, along, x: side * out, turn, optional: out > PLANTING.optionalFrom };
        site.place(object.name, spot, (kit) => object.build(kit, rng(seed)));
    }
}
