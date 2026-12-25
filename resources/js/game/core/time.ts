/** Fixed simulation timestep. All simulation timers count in steps or in seconds derived from this. */
export const SIM_HZ = 60;
export const SIM_DT = 1 / SIM_HZ;
/** Longest stall the loop will try to catch up on; anything beyond is dropped so a hidden tab never spirals. */
export const MAX_CATCHUP_STEPS = 5;

/** Number of fixed steps that best approximates `seconds`. */
export const stepsFor = (seconds: number): number => Math.max(1, Math.round(seconds * SIM_HZ));

/** Steps end this share of a step after the moment being shown, once settled, so that a frame that comes a little early has one ready. */
const LEAD = 0.1;
/** How strongly they are drawn to that: this share of what's off, for each step of time that goes by. */
const SETTLE = 0.05;

/**
 * Turns the time each frame takes into fixed steps. Steps rarely end just when a frame is shown, so everything is drawn part of
 * the way from where it was before the latest step to where it is after it: `share`, from 0 to 1.
 *
 * A screen that shows a whole number of frames for each step, or the other way round, would show the same share of every step
 * for ever, and most of a step late if that share were small. So the share settles near all of it, by letting time run up to
 * a fortieth faster or slower for a moment, and a key pressed shows on the very next frame, as it would without fixed steps.
 */
export class StepClock {
    /** How far the latest step is ahead of the moment being shown, in steps. */
    private ahead = 0;
    /** The seconds that went by on screen in the last frame. */
    passed = 0;

    /** How many steps to do for a frame that took this long. A device that can't keep up does a few, and time runs slower. */
    advance(seconds: number): number {
        const before = this.ahead;
        const time = seconds / SIM_DT;
        let ahead = before - time;
        let steps = ahead < 0 ? Math.ceil(-ahead) : 0;
        if (steps > MAX_CATCHUP_STEPS) {
            steps = MAX_CATCHUP_STEPS;
            ahead = LEAD - steps;
        }
        ahead += steps;
        const off = ahead - LEAD;
        ahead -= (off - Math.round(off)) * SETTLE * Math.min(1, time);
        this.ahead = Math.min(1, ahead);
        this.passed = (steps + before - this.ahead) * SIM_DT;
        return steps;
    }

    get share(): number { return 1 - this.ahead; }

    /** Shows the latest step as it is. */
    reset(): void {
        this.ahead = 0;
        this.passed = 0;
    }
}
