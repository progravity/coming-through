import assert from 'node:assert/strict';
import test from 'node:test';
import { type AddressFormat, searchFor } from '../../resources/js/game/labs/address.ts';
import { CROWD_ADDRESS } from '../../resources/js/game/labs/crowd-address.ts';
import { PEOPLE_ADDRESS } from '../../resources/js/game/labs/people-address.ts';
import { PLACES_ADDRESS } from '../../resources/js/game/labs/places-address.ts';

const read = <Shown>(format: AddressFormat<Shown>, search: string): Shown => format.read(new URLSearchParams(search));
/** The address after it has been read and put right. */
const tidied = <Shown>(format: AddressFormat<Shown>, search: string): string => searchFor(format, read(format, search)).slice(1);

test('an address that makes sense stays as it is', () => {
    const good: [AddressFormat<never>, string[]][] = [
        [PEOPLE_ADDRESS as AddressFormat<never>, [
            'cast=1', 'cast=42', 'view=wardrobe', 'view=wardrobe&person=0', 'view=wardrobe&person=4821&outfit=f77',
            'view=wardrobe&body=plus&hair=bob&top=dress&pattern=dots&top-color=5&bag=waist&doing=point',
            'view=running&speed=0&from=side', 'view=running&speed=6.5&from=game&type=petite',
        ]],
        [PLACES_ADDRESS as AddressFormat<never>, ['object=bench&colors=0', 'object=cart-popcorn&colors=12', 'object=ferris&colors=999999']],
        [CROWD_ADDRESS as AddressFormat<never>, ['seed=1&people=100', 'seed=pier&people=300&from=above', 'seed=4294967295&people=7']],
    ];
    for (const [format, addresses] of good) {
        for (const address of addresses) { assert.equal(tidied(format, address), address); }
    }
});

test('the People lab falls back to the first cast, or the player', () => {
    for (const bad of ['', 'cast=0', 'cast=-3', 'cast=1.5', 'cast=lots', 'cast=10000', 'view=nowhere', 'person=12']) { assert.equal(tidied(PEOPLE_ADDRESS, bad), 'cast=1', bad); }
    for (const bad of ['person=', 'person=abc', 'person=1000000', 'outfit=77', 'outfit=x77', 'outfit=f', 'body=giant', 'hair=__proto__', 'skin=0', 'skin=9', 'skin=1.0', 'top=constructor']) {
        assert.equal(tidied(PEOPLE_ADDRESS, `view=wardrobe&${bad}`), 'view=wardrobe', bad);
    }
});

test('the running view falls back to the player from the side, at a jog', () => {
    for (const bad of ['', 'speed=6.6', 'speed=-1', 'speed=fast', 'speed=3.25', 'speed=9', 'from=below', 'from=__proto__', 'type=giant', 'type=constructor']) {
        assert.equal(tidied(PEOPLE_ADDRESS, `view=running&${bad}`), 'view=running&speed=4&from=side', bad);
    }
});

test('the Places lab falls back to the ice cream cart in its first colors', () => {
    for (const bad of ['', 'object=castle', 'object=constructor', 'object=__proto__', 'object=', 'colors=-1', 'colors=red', 'colors=1000000']) {
        assert.equal(tidied(PLACES_ADDRESS, bad), 'object=cart-ice-cream&colors=3', bad);
    }
    assert.deepEqual(read(PLACES_ADDRESS, 'object=castle&colors=8'), { object: 'cart-ice-cream', colors: 8 });
});

test('the Crowd lab falls back to seed 1, the usual number of people and the path', () => {
    for (const bad of ['', 'seed=', 'seed=%20', 'people=0', 'people=301', 'people=many', 'from=below']) { assert.equal(tidied(CROWD_ADDRESS, bad), 'seed=1&people=100', bad); }
    const { run } = read(CROWD_ADDRESS, `seed=${encodeURIComponent('Ünder & <b> 20%')}`);
    assert.equal(run.name, 'Ünder & <b> 20%');
});

test('only ?test=1 is carried over when something else is shown', () => {
    const before = new URLSearchParams('object=bench&colors=1&test=1&utm=x');
    assert.equal(searchFor(PLACES_ADDRESS, { object: 'oak', colors: 2 }, before), '?object=oak&colors=2&test=1');
});
