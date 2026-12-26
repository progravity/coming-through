// What happens in a run is announced to whoever listens, and listening never changes the run.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Announcer } from '../../resources/js/game/shared/announcer.ts';
import { makeScene, play, SEED } from './crowd/repeat.ts';

interface Things {
    ring: { times: number };
    knock: { hard: boolean };
}

test('listeners hear what they asked for, in the order it happened, once the step is over', () => {
    const announcer = new Announcer<Things>();
    const heard: string[] = [];
    announcer.on('ring', ({ times }) => { heard.push(`ring ${times}`); });
    announcer.on('knock', ({ hard }) => { heard.push(hard ? 'bang' : 'knock'); });
    announcer.announce('ring', { times: 2 });
    announcer.announce('knock', { hard: true });
    announcer.announce('ring', { times: 1 });
    assert.deepEqual(heard, []);
    announcer.tell();
    announcer.tell();
    assert.deepEqual(heard, ['ring 2', 'bang', 'ring 1']);
});

test('someone who has stopped listening hears nothing more', () => {
    const announcer = new Announcer<Things>();
    let heard = 0;
    const stop = announcer.on('ring', () => { heard++; });
    announcer.announce('ring', { times: 1 });
    announcer.tell();
    stop();
    announcer.announce('ring', { times: 1 });
    announcer.tell();
    assert.equal(heard, 1);
});

test('a listener that breaks, or tries to change what it’s told, doesn’t affect the others', (t) => {
    const complaints = t.mock.method(console, 'error', () => {});
    const announcer = new Announcer<Things>();
    const heard: number[] = [];
    announcer.on('ring', (what) => { (what as Things['ring']).times = 99; });
    announcer.on('ring', () => { throw new Error('broken'); });
    announcer.on('ring', ({ times }) => { heard.push(times); });
    announcer.announce('ring', { times: 1 });
    announcer.tell();
    assert.deepEqual(heard, [1]);
    assert.equal(complaints.mock.callCount(), 2);
});

test('a run comes out the same whether or not anyone listens', async () => {
    const scene = await makeScene();
    const alone = play(scene, SEED);
    const heard = { bump: 0, closeCall: 0, shout: 0 };
    const { announcer } = scene.promenade;
    announcer.on('bump', () => { heard.bump++; });
    announcer.on('closeCall', () => { heard.closeCall++; });
    announcer.on('shout', () => { heard.shout++; });
    assert.deepEqual(play(scene, SEED), alone);
    assert.ok(heard.bump > 2, `only ${heard.bump} bumps`);
    assert.ok(heard.closeCall > 0, 'no close calls');
    assert.ok(heard.shout > 1, `only ${heard.shout} shouts`);
});
