// Records the park again for `npm test`, after changing it on purpose. It writes the file for the processor Node was built for:
//
//   node scripts/record-places.mjs
//
// CI runs on Intel and on Apple, so both files are needed. On an Apple Mac, run it a second time with Node's darwin-x64 download, starting the
// command with `arch -x86_64`. scripts/places-fingerprints.mjs has a recording of its own.
import { writeFileSync } from 'node:fs';
import { rng } from '../resources/js/game/shared/seeded-random.ts';
import { makeParkCode } from '../tests/js/places/park.ts';
import { objectPrints, parkPrints } from '../tests/js/places/record.ts';
import { tileDrawings } from '../tests/js/places/tile-drawing.ts';

const code = makeParkCode();
const recorded = { objects: {}, tiles: await tileDrawings(code.tiles) };
for (const { key } of code.objects) {
    recorded.objects[key] = await objectPrints(code, key, rng);
}
recorded.park = await parkPrints(code);
writeFileSync(new URL(`../tests/js/places/fingerprints.${process.arch}.json`, import.meta.url), `${JSON.stringify(recorded, null, 1)}\n`);
console.log(`Recorded the park for ${process.arch}.`);
