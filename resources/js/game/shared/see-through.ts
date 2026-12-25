// Seeing the player through whatever stands in front of them. People and the park share it, so both thin out alike.
import type { Vector4 } from 'three';

/** Where the player is, seen from the camera. w above 0.5 turns seeing through on. */
export interface SeeThrough {
    value: Vector4;
}

/** For a fragment shader with `uniform vec4 uSee`: drops pixels close to the camera, or in front of the player, in a fine checkered pattern. */
export const THIN_OUT = `
    float D = vViewPosition.z, H = uSee.z, k = D / H;
    vec2 o = (vViewPosition.xy - uSee.xy * k) / vec2(.5, 1.12) / mix(.55, 1., clamp(k, 0., 1.));
    float gone = max((1. - smoothstep(.7, 1.15, length(o))) * smoothstep(.45, .95, H - D) * .86, 1. - smoothstep(.8, 1.7, D));
    ivec2 q = ivec2(gl_FragCoord.xy) & 3;
    int b = ((q.x ^ q.y) & 1) * 8 + (q.y & 1) * 4 + (((q.x ^ q.y) >> 1) & 1) * 2 + ((q.y >> 1) & 1);
    if (gone > (float(b) + .5) / 16.) discard;`;
