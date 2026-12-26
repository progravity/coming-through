// How much room there is beside someone, for stepping aside or being pushed there: up to something solid, the edge of the path, or
// somebody else.
import { hypot } from '../core/dmath.ts';
import type { Neighbors } from './neighbors.ts';
import type { CrowdPerson } from './person.ts';
import type { Solids } from './solids.ts';
import { ASIDE, PATH, SOLID_BODY } from './tuning.ts';

const { abs, max, min, sqrt } = Math;

export interface RoomTools {
    neighbors: Neighbors;
    solids: Solids;
}

/** How far a circle this wide can go along a line before it touches a spot that is `dx`, `dz` away, or Infinity if it never does. */
function until(dx: number, dz: number, toX: number, toZ: number, reach: number): number {
    const ahead = dx * toX + dz * toZ;
    const aside = abs(dx * toZ - dz * toX);
    if (ahead <= 0 || aside >= reach) { return Infinity; }
    return max(0, ahead - sqrt(reach * reach - aside * aside));
}

/** How far someone could go in a direction of length 1, up to `most` meters. `ignoring` says whose place doesn't count. */
export function roomToward(person: CrowdPerson, toX: number, toZ: number, most: number, { neighbors, solids }: RoomTools, ignoring?: (other: CrowdPerson) => boolean): number {
    const { x, z } = person;
    let room = most;
    if (toX) { room = min(room, max(0, (toX > 0 ? PATH.startEdge - x : x + PATH.startEdge) / abs(toX))); }
    solids.solidsNear(x, z, most + ASIDE.fromSolids, (dx, dz, r) => {
        room = min(room, until(dx, dz, toX, toZ, r + SOLID_BODY.radius + ASIDE.fromSolids));
    });
    const row = neighbors.rowOf(z);
    const last = neighbors.lastBeside(row);
    for (let i = neighbors.firstBeside(row); i <= last; i++) {
        for (const other of neighbors.rows[i]) {
            if (other === person || other.party === null || ignoring?.(other)) { continue; }
            // whoever already stands too close can still be moved away from
            const reach = min(ASIDE.fromOthers, hypot(other.x - x, other.z - z));
            room = min(room, until(other.x - x, other.z - z, toX, toZ, reach));
        }
    }
    return room;
}
