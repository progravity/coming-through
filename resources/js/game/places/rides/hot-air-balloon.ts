import { lerp, TAU } from '../../shared/math.ts';
import { CREAM, MILK, RED } from '../palette.ts';
import type { Ride } from './ride.ts';

const { cos, PI, sin } = Math;

const PANELS = 16;
const COLORS = [RED, '#ffd04a', MILK, '#3f9c95'];

export const hotAirBalloon: Ride = {
    name: 'Hot air balloon',
    radius: 5,
    floats: true,
    build(kit) {
        for (let i = 0; i < PANELS; i++) {
            const from = i / PANELS * TAU;
            const to = (i + 1) / PANELS * TAU;
            kit.sheet((u, v) => {
                const angle = lerp(from, to, u);
                // from the open bottom up to the top
                const up = lerp(0.22, PI, v);
                const narrow = up < 1.57 ? lerp(0.72, 1, up / 1.57) : 1;
                const radius = 4.3 * (sin(up) ** 0.82 * narrow) * (1 + 0.025 * sin(u * PI));
                return [sin(angle) * radius, 6.8 - 4.9 * cos(up), cos(angle) * radius];
            }, 3, 14, { color: COLORS[i % 4], rim: true });
        }
        kit.box(1.3, 1.0, 1.3, { color: '#b8764a', tile: 'slats', round: 0.1 });
        kit.at([0, 1.0, 0], () => kit.box(1.45, 0.12, 1.45, { color: '#8a5a3c', round: 0.05 }));
        for (const x of [-1, 1]) {
            for (const z of [-1, 1]) {
                kit.tube([[x * 0.6, 1.05, z * 0.6], [x * 0.75, 2.2, z * 0.75]], 0.03, { color: CREAM, steps: 1, sides: 4 });
            }
        }
    },
};
