// What the player's part of the game announces. promenade.ts has the announcer to listen to.
import type { Announcer } from '../shared/announcer.ts';
import type { Strength } from './tuning.ts';

export interface PlayerAnnouncements {
    /** The player bumped into someone. A brush is announced too, though it doesn't count as a bump. `time` is the seconds since the run began. */
    bump: { time: number; strength: Strength };
    /** They passed someone closely, with this many meters between the two bodies. */
    closeCall: { time: number; gap: number };
    /** They shouted, and this many people heard. */
    shout: { time: number; heard: number };
}

export type PlayerAnnouncer = Announcer<PlayerAnnouncements>;
