import assert from 'node:assert/strict';
import test from 'node:test';
import { parseSeed } from '../../resources/js/game/core/rng.ts';
import { chooseRun, describeRun, linkToRun, type Run } from '../../resources/js/game/run.ts';

const ask = (search: string, smallScreen = false): Run => chooseRun(new URLSearchParams(search), smallScreen);
const again = (run: Run, smallScreen: boolean): Run => ask(new URL(linkToRun(run, 'https://example.test/play?x=1#y')).search, smallScreen);

test('a run that’s asked for is the same on every screen', () => {
    for (const search of ['seed=42', 'seed=pier', 'seed=pier&people=30']) { assert.deepEqual(ask(search, true), ask(search)); }
    assert.equal(ask('seed=pier').seed, parseSeed('pier'));
    assert.equal(ask('seed=pier').people, 100);
});

test('other visits get a new run each time, with fewer people on a small screen', () => {
    for (const search of ['', 'seed=', 'seed=%20']) { assert.notEqual(ask(search).seed, ask(search).seed); }
    assert.equal(ask('').people, 100);
    assert.equal(ask('', true).people, 60);
});

test('the link repeats a run on any screen', () => {
    for (const run of [ask(''), ask('', true), ask('seed=pier'), ask(`seed=${encodeURIComponent('Ünder & <b> 20%')}&people=7`)]) {
        assert.deepEqual(again(run, true), run);
        assert.deepEqual(again(run, false), run);
    }
    assert.equal(linkToRun(ask('seed=pier'), 'https://example.test/play?seed=other&people=9#y'), 'https://example.test/play?seed=pier');
});

test('a number of people that makes no sense is ignored', () => {
    for (const people of ['0', '301', '-5', '1e2', 'lots', '12.5']) { assert.equal(ask(`seed=1&people=${people}`).people, 100); }
});

test('the menu only mentions how many people there are when it isn’t the usual number', () => {
    assert.equal(describeRun(ask('seed=pier')), 'Seed pier');
    assert.equal(describeRun(ask('seed=9&people=60')), 'Seed 9, 60 people');
});
