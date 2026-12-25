import test from 'node:test';
import { checkCloseUp } from './people/expected.ts';

test('people still have the same shape and skeleton close up, part 1 of 4', () => checkCloseUp(0, 4));
