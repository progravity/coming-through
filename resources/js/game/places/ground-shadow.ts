// Shadows on the ground: each object drawn again, pressed flat along the sunlight.
import { DoubleSide, EqualStencilFunc, IncrementStencilOp, MeshBasicMaterial } from 'three';

/** How far a shadow falls along x and z for each meter of height. */
const FALL = { x: '.5556', z: '.8333' };

/** `height` is how far off the ground it's drawn, so that it doesn't flicker against it. */
export function makeGroundShadow(color: string, opacity: number, height: number): MeshBasicMaterial {
    const material = new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: DoubleSide });
    // draws each pixel once, so shadows don't get darker where they overlap
    material.stencilWrite = true;
    material.stencilFunc = EqualStencilFunc;
    material.stencilRef = 0;
    material.stencilZPass = IncrementStencilOp;
    const ground = height.toFixed(3);
    material.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `vec4 wp = vec4(transformed, 1.);
#ifdef USE_INSTANCING
 wp = instanceMatrix * wp;
#endif
 wp = modelMatrix * wp; float up = max(wp.y - ${ground}, 0.); wp.xyz = vec3(wp.x - up * ${FALL.x}, ${ground}, wp.z - up * ${FALL.z}); vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;`);
    };
    material.customProgramCacheKey = () => `flat${height}`;
    return material;
}
