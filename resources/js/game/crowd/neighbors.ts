// Who is near whom. People only need to know about others within a few steps, so everyone is sorted into rows across the path
// and each looks only at their own and the ones beside it.
import { clamp } from '../shared/math.ts';
import type { CrowdPerson, Passerby } from './person.ts';
import type { Player } from '../player/player.ts';
import type { Surroundings } from './surroundings.ts';

const { floor, max, min } = Math;

/** Meters along the path in each row. The first begins this far behind the middle. */
const ROW = 3;
const BEHIND = 33;
const ROWS = 22;

export class Neighbors {
    readonly rows: Passerby[][] = Array.from({ length: ROWS }, () => []);
    private readonly surroundings: Surroundings;

    constructor(surroundings: Surroundings) {
        this.surroundings = surroundings;
    }

    /** The player goes last in their row, which decides the order that people take account of others in. */
    sort(people: readonly CrowdPerson[], player: Player | null): void {
        for (const row of this.rows) { row.length = 0; }
        for (const person of people) { this.rows[this.rowOf(person.z)].push(person); }
        if (player) { this.rows[this.rowOf(player.z)].push(player); }
    }

    rowOf(z: number): number {
        return clamp(floor((z - this.surroundings.center + BEHIND) / ROW), 0, ROWS - 1);
    }

    /** The first and last rows to look at from a row. */
    firstBeside(row: number): number {
        return max(0, row - 1);
    }

    lastBeside(row: number): number {
        return min(ROWS - 1, row + 1);
    }
}
