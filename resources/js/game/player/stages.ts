// The five stages of motion, from a normal walk to a sprint, and the one smooth curve that speed builds along through them. The
// stages are only names for points on it: nothing changes from one to the next in steps. All of it is plain arithmetic, so it comes
// out the same everywhere, and it's worked out from the tuning each time, because /play?tune=1 changes that during a run.
import { clamp, lerp, smoothstep } from '../shared/math.ts';
import { MOMENTUM, SPEED, STAGES, THUMB } from './tuning.ts';

const { max, min } = Math;

export type StageName = (typeof STAGES)[number]['name'];

/** The stage whose speed is nearest to this one. */
export function stageAt(speed: number): StageName {
    let i = 0;
    while (i < STAGES.length - 1 && speed >= (STAGES[i].speed + STAGES[i + 1].speed) / 2) { i++; }
    return STAGES[i].name;
}

/** A piece of the curve: from one speed to another in so many seconds, and how steep it is at either end. */
interface Piece {
    seconds: number;
    from: number;
    to: number;
    leaving: number;
    arriving: number;
}

/** The two pieces: up to a slow jog, and from there to top speed. */
const pieces: [Piece, Piece] = [
    { seconds: 1, from: 0, to: 0, leaving: 0, arriving: 0 },
    { seconds: 1, from: 0, to: 0, leaving: 0, arriving: 0 },
];

/** Works out the pieces. How steep they are where they meet is between the two, nearer to the gentler one, so the speed never overshoots or falls. */
function curve(): typeof pieces {
    const [first, second] = pieces;
    const starting = min(SPEED.starting, SPEED.top);
    first.from = starting;
    first.to = clamp(SPEED.jogging, starting, SPEED.top);
    first.seconds = max(0.1, MOMENTUM.jogsIn);
    second.from = first.to;
    second.to = SPEED.top;
    second.seconds = max(0.1, MOMENTUM.buildsIn - first.seconds);
    const before = (first.to - first.from) / first.seconds;
    const after = (second.to - second.from) / second.seconds;
    const weighBefore = 2 * second.seconds + first.seconds;
    const weighAfter = second.seconds + 2 * first.seconds;
    const between = before > 0 && after > 0 ? (weighBefore + weighAfter) / (weighBefore / before + weighAfter / after) : 0;
    first.leaving = clamp(1.5 * before - 0.5 * between, 0, 3 * before);
    first.arriving = between;
    second.leaving = between;
    second.arriving = after;
    return pieces;
}

function along({ arriving, from, leaving, seconds, to }: Piece, share: number): number {
    const t2 = share * share;
    const t3 = t2 * share;
    return from + (to - from) * (3 * t2 - 2 * t3) + seconds * (leaving * (t3 - 2 * t2 + share) + arriving * (t3 - t2));
}

/** Halving the piece this often finds a place on it to well under a millionth of a second. */
const HALVINGS = 26;

/** The speed someone reaches by going on cleanly for this long from this speed. */
export function speedAfter(speed: number, seconds: number): number {
    const [first, second] = curve();
    if (speed >= second.to) { return second.to; }
    const jogging = speed >= first.to;
    const piece = jogging ? second : first;
    let least = 0;
    let most = 1;
    for (let i = 0; i < HALVINGS; i++) {
        const middle = (least + most) / 2;
        if (along(piece, middle) <= speed) { least = middle; } else { most = middle; }
    }
    const left = least * piece.seconds + seconds - piece.seconds;
    if (left < 0) { return along(piece, (left + piece.seconds) / piece.seconds); }
    return jogging || left >= second.seconds ? second.to : along(second, left / second.seconds);
}

/** The fastest a thumb pushed this far lets them go, however much momentum they have. Keys are always a full push. */
export function thumbLimit(far: number): number {
    if (far >= THUMB.free) { return Infinity; }
    const { jogs, walks } = THUMB;
    const jogging = max(SPEED.starting, SPEED.jogging);
    if (far <= walks[1]) { return SPEED.starting * smoothstep(0, walks[0], far); }
    if (far <= jogs[1]) { return lerp(SPEED.starting, jogging, smoothstep(walks[1], jogs[0], far)); }
    return lerp(jogging, max(jogging, SPEED.top), smoothstep(jogs[1], THUMB.free, far));
}
