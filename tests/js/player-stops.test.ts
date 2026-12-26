// How the player comes to a stop: the body stops as fast as the handling says, and the feet and knees have to be done soon after.
import assert from 'node:assert/strict';
import test from 'node:test';
import { SPEED, STAGES } from '../../resources/js/game/player/tuning.ts';
import { play, TYPES } from './people/plans.ts';
import { Played } from './people/played.ts';
import { bend } from './people/stride.ts';

const { abs, hypot, max } = Math;
/** Moments of a stride to begin at. */
const MOMENTS = [0, 4, 9, 13, 18];

test('they stop in a step or two and then stand with their feet together', () => {
    for (const type of TYPES) {
        for (const { speed } of STAGES) {
            for (const moment of MOMENTS) {
                const { played } = play(type, speed, [[0, []]], 1 / 60, moment);
                let landed = 0;
                let was = { L: true, R: true };
                played.frames(1.2, ({ feet: { L, R } }) => {
                    landed += Number(L.planted && !was.L) + Number(R.planted && !was.R);
                    was = { L: L.planted, R: R.planted };
                });
                const { now, standing } = played.actor.motion!;
                const who = `${type} from ${speed}`;
                assert.ok(standing && now.running === 0, `${who} is still moving their feet`);
                assert.ok(landed <= 4, `${who} takes ${landed} steps`);
                const { z } = played.actor.mesh.position;
                for (const foot of [played.joint('footL'), played.joint('footR')]) {
                    assert.ok(abs(foot.z - z) < 0.1, `${who} stands with a foot ${foot.z - z} m out`);
                }
            }
        }
    }
});

/** Standing the way anyone stands: upright, knees almost straight and feet together. */
function standsNormally(played: Played, height: number): boolean {
    const { x, z } = played.actor.mesh.position;
    const at = (name: 'hips' | 'thighL' | 'shinL' | 'footL' | 'thighR' | 'shinR' | 'footR') => played.joint(name);
    const knees = max(bend(at('thighL'), at('shinL'), at('footL')), bend(at('thighR'), at('shinR'), at('footR')));
    const out = max(...[at('footL'), at('footR')].map((foot) => hypot(foot.x - x, foot.z - z)));
    return played.actor.motion!.standing && at('hips').y > height * 0.975 && knees < 25 && out < 0.18;
}

test('they stand normally soon after letting go: usually within 0.45 seconds, and from a sprint within 0.6', () => {
    for (const type of TYPES) {
        const standing = new Played({ type });
        standing.frames(1);
        const height = standing.joint('hips').y;
        assert.ok(standsNormally(standing, height));
        for (const { speed } of STAGES) {
            const took = Array.from({ length: 12 }, (_, i) => {
                const { played } = play(type, speed, [[0, []]], 1 / 60, i * 2);
                let last = 1;
                for (let frame = 2; frame <= 70; frame++) {
                    played.frame();
                    if (!standsNormally(played, height)) { last = frame; }
                }
                return (last + 1) / 60;
            }).sort((one, other) => one - other);
            const [usually, longest] = [took[6], took.at(-1)!];
            const [soon, latest] = speed === SPEED.top ? [0.6, 0.67] : [0.45, 0.57];
            assert.ok(usually <= soon && longest <= latest, `${type} from ${speed} m/s: usually ${usually} s, at most ${longest} s`);
        }
    }
});

test('setting off again before that, they just go', () => {
    for (const { speed } of STAGES) {
        for (const pause of [0.05, 0.15, 0.3]) {
            const { played } = play('average', speed, [[0, []]], pause, 0);
            played.press('KeyW');
            const { z } = played.player;
            played.frames(0.25);
            assert.ok(z - played.player.z > 0.25, `after ${pause} s of stopping from ${speed} m/s they only get ${z - played.player.z} m`);
        }
    }
});
