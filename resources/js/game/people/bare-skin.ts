// Skin goes on only where it shows: the neck, the arms past the sleeves, the hands, and the legs below the hem.
import { smoothstep } from '../shared/math.ts';
import { swatch } from './atlas.ts';
import { addArm, addLeg, addTorso } from './body-cage.ts';
import type { Body } from './body.ts';
import { Cage } from './cage.ts';
import { addHand } from './hand.ts';
import type { PersonMesh } from './person-mesh.ts';
import type { Outfit } from './recipe.ts';
import { isHigh } from './shoes.ts';
import { SIDES } from './skeleton.ts';
import { BOTTOMS, OUTERS, TOPS } from './wardrobe.ts';

const ARM_STATIONS = [0.09, 0.16, 0.235, 0.285, 0.335, 0.41, 0.48, 0.525];
const LEG_HEIGHTS = [0.785, 0.7, 0.61, 0.54, 0.485, 0.43, 0.34, 0.25, 0.15, 0.09, 0.05];
const SOCK_TOP = 0.13;

export function addBareSkin(mesh: PersonMesh, body: Body, outfit: Outfit, level: number): void {
    addUpperSkin(mesh, body, outfit, level);
    addLegs(mesh, body, outfit, level);
}

function addUpperSkin(mesh: PersonMesh, body: Body, { top, outer }: Outfit, level: number): void {
    const { sleeve } = TOPS[top];
    const outerSleeve = OUTERS[outer]?.sleeve ?? 0;
    const sleeveEnd = Math.max(sleeve, outerSleeve);
    const cage = new Cage();
    const armholes = addTorso(cage, body, { heights: sleeve ? [1.225] : [1.15, 1.225], neck: true });
    for (const [name, side] of SIDES) {
        const wrist = sleeveEnd
            // a little of the arm runs up inside the sleeve
            ? addArm(cage, body, side, { stations: [Math.max(0.06, sleeveEnd - 0.04), ...ARM_STATIONS.filter((along) => along > sleeveEnd - 0.02)] })
            : addArm(cage, body, side, { from: armholes[name], stations: ARM_STATIONS });
        addHand(cage, body, side, wrist);
    }
    mesh.addCage(cage, level, { place: body.place, uv: () => swatch('skin') });
}

function addLegs(mesh: PersonMesh, body: Body, { top, bottom, shoes }: Outfit, level: number): void {
    const worn = TOPS[top].dress ?? BOTTOMS[bottom];
    const hem = worn.skirt ?? worn.hem;
    const heights = LEG_HEIGHTS.filter((height) => height < hem + 0.11);
    if (heights.length < 2) { return; }
    const cage = new Cage();
    // drawn in at the ankle, so that it stays inside the shoe
    const ease = isHigh(shoes)
        ? (height: number) => -0.007 * smoothstep(0.17, 0.13, height)
        : (height: number) => -0.003 * smoothstep(0.1, 0.07, height);
    const region = (height: number) => (height < SOCK_TOP && shoes !== 'loafer' ? 'sock' : 'leg');
    for (const [, side] of SIDES) {
        addLeg(cage, body, side, { heights, ease, region });
    }
    mesh.addCage(cage, level, { place: body.place, uv: (_uv, part) => swatch(part === 'sock' ? 'white' : 'skin') });
}
