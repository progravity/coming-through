// A planted foot tilts by rocking on its heel or peeling up over its ball.

/** How far the heel is behind the ankle, and the ball in front of it, in meters. */
const HEEL = 0.05;
const BALL = 0.105;
/** How far the tips of the toes are in front of the ball. */
const TOES = 0.06;

/** Where the ankle is above the ground and in front of where it stands flat. */
export interface Ankle {
    y: number;
    z: number;
}

/** Where a foot's tilt puts the ankle. Below 0 it's up on the heel, and above 0 up on the ball. `tip` lifts the ball too, up on the toes. */
export function tiltAnkle(pitch: number, ankleHeight: number, out: Ankle, tip = 0): Ankle {
    const s = Math.sin(pitch);
    const c = Math.cos(pitch);
    if (pitch < 0) {
        out.z = -HEEL + HEEL * c + ankleHeight * s;
        out.y = ankleHeight * c - HEEL * s;
    } else {
        out.z = BALL - BALL * c + ankleHeight * s;
        out.y = ankleHeight * c + BALL * s;
    }
    if (tip > 0) {
        out.z += TOES * (1 - Math.cos(tip));
        out.y += TOES * Math.sin(tip);
    }
    return out;
}
