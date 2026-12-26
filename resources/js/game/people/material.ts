// What people are drawn with: cel shading, a blink, and a way to see through whoever stands between the camera and the player.
import { BackSide, DoubleSide, MeshBasicMaterial, MeshToonMaterial, type Texture } from 'three';
import { DROP_PIXELS, IN_FRONT, NEAR_THE_ENDS, type SeeThrough } from '../shared/see-through.ts';
import { AREAS, EYES, faceX, faceY, SHEET } from './atlas.ts';

const [, blinkTop, blinkWidth, blinkHeight] = AREAS.blink;
const eyesLeft = (faceX(EYES.left) / SHEET).toFixed(5);
const eyesBottom = (1 - faceY(EYES.bottom) / SHEET).toFixed(5);
const blinkBottom = ((SHEET - blinkTop - blinkHeight) / SHEET).toFixed(5);

const START = `uniform float uBlink, uSolid; uniform vec4 uSee; uniform vec2 uEnds;
void main() {
  // People can stand between the camera and the player.
  if (uSee.w > .5 && uSolid < .5) {${IN_FRONT}${NEAR_THE_ENDS}${DROP_PIXELS}
  }`;

const MAP = `
  // While blinking, the eyes are read from the closed pair instead.
  vec2 tuv = vMapUv;
  vec2 e0 = vec2(${eyesLeft}, ${eyesBottom}), e1 = e0 + vec2(${blinkWidth}., ${blinkHeight}.) / ${SHEET}.;
  if (uBlink > .5 && tuv.x > e0.x + .004 && tuv.x < e1.x - .004 && tuv.y > e0.y + .004 && tuv.y < e1.y - .006) tuv += vec2(0., ${blinkBottom}) - e0;
  diffuseColor *= textureGrad(map, tuv, dFdx(vMapUv), dFdy(vMapUv));`;

const FINISH = `
  // A thin rim of light picks out the edges that face up and toward the sun.
  float rim = smoothstep(.70, .74, 1. - abs(dot(normal, normalize(vViewPosition)))) * smoothstep(.0, .25, normal.y + .25 * normal.x);
  outgoingLight += diffuseColor.rgb * rim * .3;
#include <opaque_fragment>`;

/**
 * One person's material. Its `userData.blink.value` closes the eyes above 0.5. Set `userData.solid` to { value: 1 } before
 * it's first drawn for someone who should never be seen through.
 */
export function makePersonMaterial(map: Texture, ramp: Texture, seeThrough: SeeThrough): MeshToonMaterial {
    const material = new MeshToonMaterial({ map, gradientMap: ramp, side: DoubleSide });
    material.userData.blink = { value: 0 };
    material.onBeforeCompile = (shader) => {
        material.userData.solid ??= { value: 0 };
        shader.uniforms.uBlink = material.userData.blink;
        shader.uniforms.uSee = seeThrough;
        shader.uniforms.uEnds = seeThrough.ends;
        shader.uniforms.uSolid = material.userData.solid;
        shader.fragmentShader = shader.fragmentShader
            .replace('void main() {', START)
            .replace('#include <map_fragment>', MAP)
            .replace('#include <opaque_fragment>', FINISH);
    };
    // Everyone shares one compiled shader.
    material.customProgramCacheKey = () => 'cel';
    return material;
}

/** The dark outline: the same shape, a little fatter, seen from the inside. */
export function makeInkMaterial(): MeshBasicMaterial {
    const material = new MeshBasicMaterial({ color: '#2a2030', side: BackSide });
    material.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * .0032;');
    };
    return material;
}
