import test from 'node:test';
import { checkCloseUp } from './people/expected.ts';

test('people still have the same shape and skeleton close up, part 3 of 4', () => checkCloseUp(2, 4));
