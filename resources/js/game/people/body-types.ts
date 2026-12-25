// The ten body types. Each is drawn at a common height of 1.75 m, then stretched to its own.

/** Half the width, then how far it reaches in front and behind, in meters. */
type Girth = readonly [halfWidth: number, front: number, back: number];

export interface BodyType {
    name: string;
    sex: 'm' | 'f';
    /** Height and leg length, against the common figure's. */
    tall: number;
    legLength: number;
    /** Half the width across the shoulders, in meters. */
    shoulder: number;
    chest: Girth;
    waist: Girth;
    hip: Girth;
    /** How far each of these stands out, in meters. */
    belly: number;
    bust: number;
    pecs: number;
    glutes: number;
    /** How thick these are, against the common figure's. */
    armSize: number;
    legSize: number;
    neckSize: number;
    /** From -1 for a thin face to 1 for a full one. */
    fullFace: number;
    /** Above 0 is heavier than average and below it lighter. Changes how someone walks and takes a bump. */
    heavy: number;
}

export type BodyTypeName = 'lean' | 'average' | 'athletic' | 'stocky' | 'big' | 'petite' | 'slender' | 'sporty' | 'curvy' | 'plus';

/** The order matters: people are rolled from it. */
export const BODY_TYPES: Record<BodyTypeName, BodyType> = {
    lean: {
        name: 'Lean', sex: 'm', tall: 1.03, legLength: 1.03, shoulder: 0.178,
        chest: [0.152, 0.1, 0.098], waist: [0.126, 0.085, 0.072], hip: [0.148, 0.086, 0.108],
        belly: 0, bust: 0, pecs: 0.004, glutes: 0.008, armSize: 0.86, legSize: 0.88, neckSize: 0.92, fullFace: -0.6, heavy: -0.13,
    },
    average: {
        name: 'Average', sex: 'm', tall: 1.01, legLength: 1, shoulder: 0.188,
        chest: [0.167, 0.113, 0.106], waist: [0.147, 0.102, 0.082], hip: [0.161, 0.096, 0.114],
        belly: 0.008, bust: 0, pecs: 0.006, glutes: 0.01, armSize: 1, legSize: 1, neckSize: 1, fullFace: 0, heavy: 0,
    },
    athletic: {
        name: 'Athletic', sex: 'm', tall: 1.05, legLength: 1.01, shoulder: 0.209,
        chest: [0.187, 0.128, 0.118], waist: [0.143, 0.098, 0.084], hip: [0.159, 0.096, 0.12],
        belly: 0, bust: 0, pecs: 0.014, glutes: 0.014, armSize: 1.2, legSize: 1.08, neckSize: 1.17, fullFace: -0.1, heavy: 0,
    },
    stocky: {
        name: 'Stocky', sex: 'm', tall: 0.955, legLength: 0.95, shoulder: 0.2,
        chest: [0.186, 0.132, 0.12], waist: [0.176, 0.137, 0.096], hip: [0.176, 0.112, 0.12],
        belly: 0.028, bust: 0, pecs: 0.008, glutes: 0.008, armSize: 1.16, legSize: 1.12, neckSize: 1.17, fullFace: 0.5, heavy: 0.12,
    },
    big: {
        name: 'Big', sex: 'm', tall: 1.02, legLength: 0.97, shoulder: 0.208,
        chest: [0.205, 0.15, 0.134], waist: [0.21, 0.172, 0.115], hip: [0.2, 0.134, 0.134],
        belly: 0.055, bust: 0.008, pecs: 0, glutes: 0.012, armSize: 1.27, legSize: 1.24, neckSize: 1.25, fullFace: 1, heavy: 0.25,
    },
    petite: {
        name: 'Petite', sex: 'f', tall: 0.905, legLength: 0.98, shoulder: 0.152,
        chest: [0.133, 0.092, 0.09], waist: [0.109, 0.08, 0.068], hip: [0.15, 0.086, 0.114],
        belly: 0, bust: 0.024, pecs: 0, glutes: 0.016, armSize: 0.78, legSize: 0.9, neckSize: 0.8, fullFace: -0.3, heavy: -0.1,
    },
    slender: {
        name: 'Slender', sex: 'f', tall: 0.985, legLength: 1.035, shoulder: 0.16,
        chest: [0.137, 0.092, 0.09], waist: [0.11, 0.079, 0.069], hip: [0.152, 0.086, 0.112],
        belly: 0, bust: 0.022, pecs: 0, glutes: 0.014, armSize: 0.79, legSize: 0.88, neckSize: 0.8, fullFace: -0.5, heavy: -0.12,
    },
    sporty: {
        name: 'Sporty', sex: 'f', tall: 0.97, legLength: 1.01, shoulder: 0.173,
        chest: [0.15, 0.1, 0.1], waist: [0.12, 0.085, 0.076], hip: [0.163, 0.092, 0.124],
        belly: 0, bust: 0.026, pecs: 0, glutes: 0.024, armSize: 0.92, legSize: 1.03, neckSize: 0.88, fullFace: -0.2, heavy: 0,
    },
    curvy: {
        name: 'Curvy', sex: 'f', tall: 0.94, legLength: 0.98, shoulder: 0.165,
        chest: [0.152, 0.105, 0.1], waist: [0.13, 0.097, 0.08], hip: [0.186, 0.104, 0.134],
        belly: 0.012, bust: 0.046, pecs: 0, glutes: 0.032, armSize: 0.95, legSize: 1.13, neckSize: 0.85, fullFace: 0.3, heavy: 0.08,
    },
    plus: {
        name: 'Plus', sex: 'f', tall: 0.955, legLength: 0.96, shoulder: 0.18,
        chest: [0.182, 0.13, 0.122], waist: [0.186, 0.143, 0.106], hip: [0.217, 0.134, 0.142],
        belly: 0.035, bust: 0.055, pecs: 0, glutes: 0.032, armSize: 1.2, legSize: 1.28, neckSize: 0.98, fullFace: 0.9, heavy: 0.22,
    },
};
