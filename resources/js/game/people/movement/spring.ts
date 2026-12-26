// Damped springs, which nearly everything above the feet moves on: they lag, overshoot a little and settle.

import { lerp } from '../../shared/math.ts';

/** In radians a second. */
const RUNNING_STIFFER = 50;

export interface Spring {
    /** Where it is. */
    x: number;
    /** How fast it's moving. */
    v: number;
}

/** How a spring behaves. */
export interface Feel {
    /** How quickly it follows, in radians a second. Higher is stiffer. */
    frequency: number;
    /** 1 settles without overshooting. Lower swings past and back. */
    damping: number;
}

export const newSpring = (x = 0): Spring => ({ x, v: 0 });

/** Moves a spring toward `target` for `dt` seconds. `push` is an extra acceleration. */
export function moveSpring(spring: Spring, target: number, frequency: number, damping: number, dt: number, push = 0): void {
    if (frequency * dt < 0.6) {
        spring.v += (frequency * frequency * (target - spring.x) - 2 * damping * frequency * spring.v + push) * dt;
        spring.x += spring.v * dt;
        return;
    }
    // Long steps would make that blow up. This way stays steady at any frame rate.
    const f = 1 + 2 * dt * damping * frequency;
    const k = dt * frequency * frequency;
    const share = 1 / (f + dt * k);
    const { x } = spring;
    const v = spring.v + push * dt;
    spring.x = (f * x + dt * v + dt * k * target) * share;
    spring.v = (v + k * (target - x)) * share;
}

/** How a spring behaves when it has to keep up with someone running, 0 to 1, whose steps would leave the usual one behind. */
export function springRunning(spring: Spring, target: number, feel: Feel, dt: number, running: number): void {
    moveSpring(spring, target, feel.frequency + RUNNING_STIFFER * running, lerp(feel.damping, 1, running), dt);
}

export function springTo(spring: Spring, target: number, feel: Feel, dt: number, push = 0): void {
    moveSpring(spring, target, feel.frequency, feel.damping, dt, push);
}

/** The share of the way to go in `dt` seconds when easing toward something at `rate` a second. */
export const easing = (rate: number, dt: number): number => 1 - Math.exp(-dt * rate);
