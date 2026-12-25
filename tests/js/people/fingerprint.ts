// Fingerprints: a short hash of exact bytes, so that even the last bit of one number shows. The page and Node both use
// these. scripts/people-fingerprints.mjs sends them into the page as text, so they may only use each other.

type Bytes = string | ArrayBufferView;

export async function digest(parts: Bytes[]): Promise<string> {
    const text = new TextEncoder();
    const chunks = parts.map((part) => (typeof part === 'string'
        ? text.encode(`${part}\n`)
        : new Uint8Array(part.buffer, part.byteOffset, part.byteLength)));
    const all = new Uint8Array(chunks.reduce((length, chunk) => length + chunk.length, 0));
    let at = 0;
    for (const chunk of chunks) {
        all.set(chunk, at);
        at += chunk.length;
    }
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', all));
    return Array.from(hash.slice(0, 8), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** The recipe as text, with its keys sorted: what someone is matters, not the order it was written down in. */
export function recipePrint(recipe: object): Promise<string> {
    const sorted = (_key: string, value: unknown) => (value && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
        : value);
    return digest([JSON.stringify(recipe, sorted)]);
}

interface Geometry {
    attributes: Record<string, { array: unknown }>;
    index: { array: unknown } | null;
}

export function geometryPrint(geometry: Geometry): Promise<string> {
    const names = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'];
    const arrays = names.map((name) => geometry.attributes[name].array as ArrayBufferView);
    return digest([...arrays, geometry.index!.array as ArrayBufferView]);
}

interface Point {
    x: number;
    y: number;
    z: number;
}

interface Skeleton {
    bones: { name: string; parent: { name: string } | null; position: Point }[];
    grip: { L: Point; R: Point };
}

/** Every bone, what it hangs from and where, how a phone sits in each hand, and how far the arms hang out. */
export function skeletonPrint(skeleton: Skeleton, armNeed: number): Promise<string> {
    const numbers: number[] = [armNeed];
    const names: string[] = [];
    for (const { name, parent, position } of skeleton.bones) {
        names.push(`${name}<${parent?.name || '-'}`);
        numbers.push(position.x, position.y, position.z);
    }
    for (const { x, y, z } of [skeleton.grip.L, skeleton.grip.R]) {
        numbers.push(x, y, z);
    }
    return digest([names.join(), new Float64Array(numbers)]);
}
