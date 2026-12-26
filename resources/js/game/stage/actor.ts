// Someone on stage: a walker with what it takes to draw them only as well as it shows. On the path, figure.ts moves
// them by what the crowd and the player do.
import { BufferGeometry, type Material, MeshBasicMaterial, SkinnedMesh } from 'three';
import type { Levels } from '../people/detail-levels.ts';
import { makeWalker, type Walker } from '../people/movement/walker.ts';
import type { Person } from '../people/person.ts';
import type { Random } from '../shared/seeded-random.ts';

/** People in the crowd have detail levels. Those in the People and Places labs are always drawn in full. */
export type ActorBody = Person & Partial<Levels>;

export interface Actor extends Walker {
    body: ActorBody;
    x: number;
    z: number;
    /** Whether they, or their shadow, are in view. */
    seen: boolean;
    /** The detail level they're drawn at. `lod` is the one that decides how often their body moves, and options never change that. */
    drawn?: number;
    /** Seconds since their body last moved. */
    wait: number;
    /** What their blinks, glances and stray steps are rolled with. Nothing but how they look may depend on it. */
    random: Random;
    /** Casts their shadow, at a simpler level. */
    shade?: SkinnedMesh;
}

/** `own` rolls what they are like. */
export const makeActor = (body: ActorBody, inkMaterial: Material, own: Random, random: Random): Actor => ({
    ...makeWalker(body, inkMaterial, own),
    body,
    random,
    x: 0,
    z: 0,
    seen: false,
    wait: 0,
});

/** What the stand-ins that cast shadows are drawn with. */
export const makeShadeMaterial = (): MeshBasicMaterial => new MeshBasicMaterial({ colorWrite: false, depthWrite: false });

/** Shadows are cast by a stand-in one detail level simpler. It's drawn only while shadows are being made. */
export function addShade(actor: Actor, shades: BufferGeometry[], material: Material): void {
    const { mesh } = actor;
    const shade = new SkinnedMesh(shades[0], material);
    shade.bindMode = 'detached';
    shade.bind(mesh.skeleton, mesh.bindMatrix);
    shade.frustumCulled = false;
    shade.boundingSphere = mesh.boundingSphere;
    shade.castShadow = true;
    shade.visible = false;
    shade.onBeforeRender = (_renderer, _scene, _camera, geometry) => { geometry.drawRange.count = 0; };
    shade.onBeforeShadow = (_renderer, _object, _camera, _shadowCamera, geometry) => { geometry.drawRange.count = Infinity; };
    mesh.add(shade);
    actor.shade = shade;
}

/** Gives someone the same full detail at every level, as the player has: they're always close. */
export function inFullThroughout(body: ActorBody): ActorBody {
    const { geo } = body;
    body.lods = [geo, geo, geo, geo];
    body.shades = [0, 0, 0].map(() => {
        const shade = new BufferGeometry();
        for (const [name, attribute] of Object.entries(geo.attributes)) { shade.setAttribute(name, attribute); }
        shade.setIndex(geo.index);
        return shade;
    });
    return body;
}

/** Frees what a body has on the graphics chip. */
export function disposeBody({ geo, lods = [geo], shades = [], tex, mat }: ActorBody): void {
    for (const geometry of [...lods, ...shades]) { geometry.dispose(); }
    tex.dispose();
    if (typeof ImageBitmap === 'function' && tex.image instanceof ImageBitmap) { tex.image.close(); }
    mat.dispose();
}
