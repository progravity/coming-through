// Seeing the player through whatever stands in front of them. People and the park share it, so both thin out alike. People also thin
// out toward the ends of the crowd, so that nobody is seen being moved from one end to the other.
import { Vector2, Vector4 } from 'three';

/** Where the player is, seen from the camera. w above 0.5 turns seeing through on. */
export interface SeeThrough {
    value: Vector4;
    /** Where the middle of the crowd is, along the path, and how far from it people have faded away. 0 is nowhere. */
    ends: { value: Vector2 };
}

export const makeSeeThrough = (): SeeThrough => ({ value: new Vector4(), ends: { value: new Vector2() } });

/** For a fragment shader with `uniform vec4 uSee`: works out how much of what's close to the camera, or in front of the player, is `gone`. */
export const IN_FRONT = `
    float D = vViewPosition.z, H = uSee.z, k = D / H;
    vec2 o = (vViewPosition.xy - uSee.xy * k) / vec2(.5, 1.12) / mix(.55, 1., clamp(k, 0., 1.));
    float gone = max((1. - smoothstep(.7, 1.15, length(o))) * smoothstep(.45, .95, H - D) * .86, 1. - smoothstep(.8, 1.7, D));`;

/** For one with `uniform vec2 uEnds`: the same for people near the ends of the crowd. */
export const NEAR_THE_ENDS = `
    float along = cameraPosition.z - dot(viewMatrix[2].xyz, vViewPosition) - uEnds.x;
    if (uEnds.y > 0.) gone = max(gone, smoothstep(uEnds.y - 5., uEnds.y, abs(along)));`;

/** Drops that share of the pixels, in a fine checkered pattern. */
export const DROP_PIXELS = `
    ivec2 q = ivec2(gl_FragCoord.xy) & 3;
    int b = ((q.x ^ q.y) & 1) * 8 + (q.y & 1) * 4 + (((q.x ^ q.y) >> 1) & 1) * 2 + ((q.y >> 1) & 1);
    if (gone > (float(b) + .5) / 16.) discard;`;

/** For whatever only thins out in front of the player. */
export const THIN_OUT = IN_FRONT + DROP_PIXELS;
