// How places on a garment match places in its area of the texture. Building and painting both go by this.
import { inArea, type AreaName, type UV } from './atlas.ts';

/** The heights a top's area covers, in meters on the common figure. */
export const UPPER_BOTTOM = 0.78;
export const UPPER_TOP = 1.5;

/** How far down the arm a sleeve's area reaches. */
export const ARM_REACH = 0.53;

/** The same for the hips, and for the leg below them. */
export const HIPS_TOP = 1.1;
export const HIPS_REACH = 0.26;
export const LEG_TOP = 0.86;
export const LEG_REACH = 0.83;

/** For a top: [across, height] on the body, [round, meters from the shoulder] on the arm. */
export const upperUV = (body: AreaName, arm: AreaName) => ([across, along]: UV, region: string): UV => (region === 'arm'
    ? inArea(arm, across, along / ARM_REACH)
    : inArea(body, across, (UPPER_TOP - along) / (UPPER_TOP - UPPER_BOTTOM)));

/** For trousers: [across, height] on the hips and on each leg. */
export const trousersUV = ([across, height]: UV, region: string): UV => (region === 'leg'
    ? inArea('leg', across, (LEG_TOP - height) / LEG_REACH)
    : inArea('hips', across, (HIPS_TOP - height) / HIPS_REACH));
