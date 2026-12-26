// The ring on the ground around the player's feet that shows the shout recharging: it fills up, and then fades away. Trying too soon
// makes it pulse once.
import { Mesh, MeshBasicMaterial, RingGeometry, type Scene } from 'three';
import type { Player } from '../player/player.ts';
import { SHOUT } from '../player/tuning.ts';
import { clamp } from '../shared/math.ts';

const { PI, round, sin } = Math;

/** In meters. */
const RING = { inner: 0.5, outer: 0.55, height: 0.012 };
const SEGMENTS = 72;
/** Each piece of the ring is two triangles. */
const CORNERS = 6;
/** The part that's filled, and under it the whole of it, dark enough to show on pale paving. */
const COLORS = { filled: '#fffdf7', empty: '#1d2f3d' };
const SHOWS = { filled: 0.95, empty: 0.2 };
/** How long it takes to fade once it's full, and a pulse, in seconds, and how much larger that makes it. */
const FADES_IN = 0.5;
const PULSE = { lasts: 0.3, larger: 0.22 };

const makeMaterial = (color: string): MeshBasicMaterial => new MeshBasicMaterial({ color, transparent: true, depthWrite: false, fog: false });

export class ShoutRing {
    private readonly filled: Mesh<RingGeometry, MeshBasicMaterial>;
    private readonly empty: Mesh<RingGeometry, MeshBasicMaterial>;
    /** Seconds since it was full. */
    private fullFor = FADES_IN;
    private refused: number | undefined;
    private pulseLeft = 0;

    constructor(scene: Scene) {
        [this.empty, this.filled] = [COLORS.empty, COLORS.filled].map((color, order) => {
            const ring = new Mesh(new RingGeometry(RING.inner, RING.outer, SEGMENTS).rotateX(-PI / 2), makeMaterial(color));
            ring.position.y = RING.height + order * 0.002;
            // over the soft shadows
            ring.renderOrder = 2 + order;
            ring.visible = false;
            scene.add(ring);
            return ring;
        });
    }

    /** Shows how far along it is, around where the player is drawn. Without a player there's no ring. */
    show(player: Player | null, at: { x: number; z: number } | null, dt: number): void {
        const { empty, filled } = this;
        const charging = player !== null && player.recharging > 0;
        this.fullFor = charging ? 0 : this.fullFor + dt;
        const fading = clamp(1 - this.fullFor / FADES_IN);
        const visible = player !== null && fading > 0;
        filled.visible = visible;
        empty.visible = visible && charging;
        if (!visible || !at) { return; }

        if (player.refused !== this.refused) {
            this.refused = player.refused;
            if (player.refused !== undefined) { this.pulseLeft = PULSE.lasts; }
        }
        this.pulseLeft = Math.max(0, this.pulseLeft - dt);
        const size = 1 + PULSE.larger * sin(PI * this.pulseLeft / PULSE.lasts);
        const share = clamp(1 - player.recharging / SHOUT.recharge);
        filled.geometry.setDrawRange(0, round(share * SEGMENTS) * CORNERS);
        filled.material.opacity = SHOWS.filled * fading;
        empty.material.opacity = SHOWS.empty;
        for (const ring of [filled, empty]) {
            ring.position.x = at.x;
            ring.position.z = at.z;
            ring.scale.setScalar(size);
        }
    }
}
