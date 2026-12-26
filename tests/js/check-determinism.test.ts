import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-expect-error a plain script, without types
import { problems } from '../../scripts/check-determinism.mjs';

const count = (name: string, code: string): number => problems(name, code).length;

test('Math.random is refused everywhere but in the seeded random numbers', () => {
    assert.equal(count('main.ts', 'const x = Math.random();'), 1);
    assert.equal(count('core/rng.ts', 'const x = Math.random();'), 0);
});

test('the rules may only use exact math', () => {
    for (const code of ['Math.sin(x)', 'const { abs, cos } = Math;', 'x ** 2', 'const { sin: s } = Math;', 'use(Math)', "import { lerp, wrapAngle } from '../shared/math.ts';"]) {
        assert.equal(count('crowd/crowd.ts', code), 1, code);
        assert.equal(count('player/view.ts', code), 1, code);
        assert.equal(count('stage/cast.ts', code), 0, code);
    }
    for (const code of ['const { abs, max } = Math;', 'Math.sqrt(x)', '// like Math.sin', "import { sin } from '../core/dmath.ts';"]) {
        assert.equal(count('crowd/crowd.ts', code), 0, code);
    }
});
