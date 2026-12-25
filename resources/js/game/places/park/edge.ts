// One register for everything that stands along the edge of the path, so that no two things share a place.
import { shortest, type Side } from './stretch.ts';

/** How far to look for a free place, in steps to one side and then the other. */
const STEP = 0.25;
const TRIES = 60;

interface Claim {
    along: number;
    /** Half the length it takes up. */
    room: number;
    /** Only keeps lamps away, because they need clear air above them. */
    lampsOnly?: boolean;
}

export class Edge {
    private claims: Record<Side, Claim[]> = { 1: [], [-1]: [] };

    /** Takes a place whether or not something is there. */
    keep(side: Side, claim: Claim): void {
        this.claims[side].push(claim);
    }

    /** Takes the nearest free place and says where it is, or null if there is none near. */
    claim(side: Side, along: number, room: number): number | null {
        for (let i = 0; i < TRIES; i++) {
            const place = along + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * STEP;
            if (this.isFree(side, place, room)) {
                this.claims[side].push({ along: place, room });
                return place;
            }
        }
        return null;
    }

    /** Once the lamps are up, the places kept clear of them are free for other things. */
    lampsAreUp(): void {
        for (const side of [1, -1] as const) {
            this.claims[side] = this.claims[side].filter(({ lampsOnly }) => !lampsOnly);
        }
    }

    private isFree(side: Side, along: number, room: number): boolean {
        return !this.claims[side].some((other) => Math.abs(shortest(other.along - along)) < other.room + room);
    }
}
