// The one material everything in the park is drawn with: painted tiles, lit in the same flat steps as people.
import { DoubleSide, MeshToonMaterial, type Texture } from 'three';
import { type SeeThrough, THIN_OUT } from '../shared/see-through.ts';
import { tileNumber } from './tiles/tiles.ts';

/** The park along the path, the ground it stands on, and what is far behind it. */
export type Distance = 'near' | 'ground' | 'far';

/** Tells three.js which compiled shader each one uses. */
const SHADER_NAMES: Record<Distance, string> = { near: 'place', ground: 'placeLand', far: 'placeFar' };

const VERTEX_START = `attribute vec2 auv; attribute float layer; varying vec2 vT; varying float vLay;
void main() { vT = auv; vLay = layer;`;

const VERTEX_COLOR = `vColor.xyz = color;
#ifdef USE_INSTANCING_COLOR
 // White areas of something that moves take the color of their copy.
 if (min(color.r, min(color.g, color.b)) > .97) vColor.xyz = instanceColor.xyz;
#endif`;

const FRAGMENT_START = `precision highp sampler2DArray; uniform sampler2DArray uTiles; uniform vec4 uSee; varying vec2 vT; varying float vLay;
void main() {`;

// Nothing far away can come between the camera and the player.
const SEE_THROUGH = `
  if (uSee.w > .5) {${THIN_OUT}
  }`;

const TILE_COLOR = 'vec4 tl = texture(uTiles, vec3(vT, floor(vLay + .1))); diffuseColor.rgb = tl.rgb * mix(vec3(1.), vColor.xyz, tl.a);';

const FINISH = `// A thin rim of light on rounded things, which have a quarter added to their tile's number.
      float rim = step(.12, fract(vLay + .1) - .05) * smoothstep(.70, .74, 1. - abs(dot(normal, normalize(vViewPosition)))) * smoothstep(.0, .25, normal.y + .25 * normal.x); outgoingLight += diffuseColor.rgb * rim * .3;
      // Lamps are fully lit.
      if (floor(vLay + .1) == ${tileNumber('glow')}.) outgoingLight = diffuseColor.rgb;
#include <opaque_fragment>`;

/** Fades things into the sky with distance, on top of the usual fog. */
const HAZE: Partial<Record<Distance, string>> = {
    ground: 'gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, .7 * smoothstep(24., 80., vFogDepth));',
    far: 'gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, .16 + .84 * smoothstep(30., 200., vFogDepth));',
};

export function makeParkMaterial(distance: Distance, tiles: { value: Texture | null }, ramp: Texture, seeThrough: SeeThrough): MeshToonMaterial {
    const material = new MeshToonMaterial({ vertexColors: true, gradientMap: ramp, side: DoubleSide });
    material.onBeforeCompile = (shader) => {
        shader.uniforms.uTiles = tiles;
        shader.uniforms.uSee = seeThrough;
        shader.vertexShader = shader.vertexShader
            .replace('void main() {', VERTEX_START)
            .replace('#include <color_vertex>', VERTEX_COLOR);
        shader.fragmentShader = shader.fragmentShader
            .replace('void main() {', distance === 'far' ? FRAGMENT_START : FRAGMENT_START + SEE_THROUGH)
            .replace('#include <color_fragment>', TILE_COLOR)
            .replace('#include <opaque_fragment>', FINISH);
        const haze = HAZE[distance];
        if (haze) {
            shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', haze);
        }
    };
    material.customProgramCacheKey = () => SHADER_NAMES[distance];
    return material;
}
