// Cel shading: light falls in flat steps instead of fading. People and the park share one ramp.
import { DataTexture, LinearFilter, RedFormat } from 'three';
import { smoothstep } from './math.ts';

/** The steps from shade, through light, to the brightest patches. The edges are soft enough not to look jagged. */
export function makeCelRamp(): DataTexture {
    const levels = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
        const x = i / 255;
        levels[i] = 255 * (smoothstep(0.505, 0.52, x) * 0.84 + smoothstep(0.83, 0.845, x) * 0.16);
    }
    const ramp = new DataTexture(levels, 256, 1, RedFormat);
    ramp.minFilter = LinearFilter;
    ramp.magFilter = LinearFilter;
    ramp.needsUpdate = true;
    return ramp;
}
