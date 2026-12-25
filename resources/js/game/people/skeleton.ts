// The bones everyone has, and how strongly each one pulls a point of the skin.

export type Side = 'L' | 'R';
type LimbBone = 'clav' | 'upperArm' | 'forearm' | 'hand' | 'fingers' | 'thigh' | 'shin' | 'foot' | 'toe';
export type BoneName = 'root' | 'hips' | 'spine' | 'chest' | 'neck' | 'head' | `${LimbBone}${Side}`;

/** Each side's letter, and which way it is: +1 is the person's left, which is +x. */
export const SIDES: readonly (readonly [Side, 1 | -1])[] = [['L', 1], ['R', -1]];

const limbs = (side: Side) => ({
    [`clav${side}`]: 'chest',
    [`upperArm${side}`]: `clav${side}`,
    [`forearm${side}`]: `upperArm${side}`,
    [`hand${side}`]: `forearm${side}`,
    [`fingers${side}`]: `hand${side}`,
    [`thigh${side}`]: 'hips',
    [`shin${side}`]: `thigh${side}`,
    [`foot${side}`]: `shin${side}`,
    [`toe${side}`]: `foot${side}`,
});

/** The bone each bone hangs from. The root hangs from nothing. */
export const PARENT = {
    hips: 'root',
    spine: 'hips',
    chest: 'spine',
    neck: 'chest',
    head: 'neck',
    ...limbs('L'),
    ...limbs('R'),
} as Record<Exclude<BoneName, 'root'>, BoneName> & { root?: undefined };

/** Every bone, parents before children. The skin refers to bones by their place in this list. */
export const BONES = ['root', ...Object.keys(PARENT)] as BoneName[];

export const BONE_INDEX = Object.fromEntries(BONES.map((name, i) => [name, i])) as Record<BoneName, number>;

/** One weight for every bone, in the order of BONES, adding up to 1. */
export type Weights = ArrayLike<number> & Iterable<number>;

/** Weights from an amount for each bone that pulls. The amounts needn't add up to 1, and any below 0 count as 0. */
export function weigh(amounts: Partial<Record<BoneName, number>>): Weights {
    const weights = new Float32Array(BONES.length);
    let total = 0;
    for (const [name, amount] of Object.entries(amounts) as [BoneName, number][]) {
        weights[BONE_INDEX[name]] += Math.max(0, amount);
        total += Math.max(0, amount);
    }
    for (let i = 0; i < weights.length; i++) {
        weights[i] /= total;
    }
    return weights;
}
