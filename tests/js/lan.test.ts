import assert from 'node:assert/strict';
import test from 'node:test';
import { isSafeVitePlus, refuseUnsafeVitePlus } from '../../scripts/lan.ts';

const CORE = '@voidzero-dev/vite-plus-core';
/** What's installed, for the check to read. */
const packages = (plus: string, core: string, coreName = CORE) => (folder: string) => (
    folder === 'vite' ? { name: coreName, version: core } : { name: 'vite-plus', version: plus }
);

test('only versions of Vite+ with the fix count as safe', () => {
    for (const version of ['1.5.1', '1.5.2', '1.6.0', '1.11.1', '2.0.0', '8.4.4001']) { assert.equal(isSafeVitePlus(version), true, version); }
    for (const version of ['1.5.0', '1.4.0', '1.4.9', '0.9.12', '1.5.1-beta.1', '', 'latest']) { assert.equal(isSafeVitePlus(version), false, version); }
});

test('the dev server is not opened to the network with an unsafe Vite+, or an unsafe or unknown core', () => {
    assert.throws(() => refuseUnsafeVitePlus(packages('1.4.0', '1.4.0')), /vite-plus 1\.4\.0 is installed/);
    assert.throws(() => refuseUnsafeVitePlus(packages('1.11.1', '1.4.0')), /vite-plus-core 1\.4\.0 is installed/);
    assert.throws(() => refuseUnsafeVitePlus(packages('1.11.1', '8.3.2', 'vite')), /vite 8\.3\.2 is installed/);
    assert.doesNotThrow(() => refuseUnsafeVitePlus(packages('1.5.1', '1.5.1')));
});

test('what is installed is safe', () => {
    assert.doesNotThrow(() => refuseUnsafeVitePlus());
});
