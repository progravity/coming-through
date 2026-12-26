// The movement in resources/js/game/people/movement/, for the routines to record in Node.
import { MeshBasicMaterial, MeshToonMaterial } from 'three';
import type { Foot } from '../../../resources/js/game/people/movement/motion.ts';
import { doing, pickPause, rollHabit } from '../../../resources/js/game/people/movement/activities.ts';
import { posePerson } from '../../../resources/js/game/people/movement/pose.ts';
import { catchUp, runUp } from '../../../resources/js/game/people/movement/run-up.ts';
import { makeWalker, type Walker } from '../../../resources/js/game/people/movement/walker.ts';
import { geometryOf } from '../../../resources/js/game/people/person-geometry.ts';
import type { Recipe } from '../../../resources/js/game/people/recipe.ts';
import { buildShape } from '../../../resources/js/game/people/shape.ts';
import type { Moves } from './routines.ts';

const inkMaterial = new MeshBasicMaterial();

/** Where a foot is and is going. test-hooks.ts gives the browser's recordings the same numbers in the same order. */
const footNow = ({ planted, plant, yaw, base, pitch, toe, air, airHeight, airYaw, aim }: Foot): number[] => [
    planted ? 1 : 0, plant.x, plant.z, yaw, base, pitch, toe,
    ...(planted ? [0, 0, 0, 0, 0, 0] : [air.x, airHeight, air.z, airYaw, aim.x, aim.z]),
];

export const moves: Moves<Walker> = {
    make(recipe, random) {
        const outfit = recipe as Recipe;
        const { body, shape, armNeed } = buildShape(outfit, false);
        // Painting them needs a browser, and makes no difference to how they move.
        const material = new MeshToonMaterial();
        material.userData.blink = { value: 0 };
        return makeWalker({ o: outfit, geo: geometryOf(shape), mat: material, bp: body.joints, B: body, armNeed }, inkMaterial, random);
    },
    pose: posePerson,
    runUp,
    catchUp,
    lastSeen: ({ motion }) => (motion ? { x: motion.seenX, z: motion.seenZ } : null),
    feet({ motion }) {
        const { x, z, facing, feet } = motion!;
        return [x, z, facing, ...footNow(feet.L), ...footNow(feet.R)];
    },
    habit: rollHabit,
    doing,
    pickPause,
};
