// Draws the way the player chose in the Graphics Options menu; see options.ts. The options change what's drawn, never what
// happens, so nothing in crowd/ or player/ may know about them.
import type { GameOptions, Look } from '../options.ts';
import type { Park } from '../places/park/park.ts';
import type { Cast } from './cast.ts';
import type { Screen } from './screen.ts';
import type { Stage } from './stage.ts';

/** Pixels across each of the park's tiles. */
const TILES: Record<Look['surface'], number> = { fine: 512, standard: 256 };
/** Painting the tiles takes a moment, so the menu gets this many milliseconds to show the choice first. */
const PAINT_AFTER = 60;

export interface GraphicsParts {
    park: Park;
    stage: Stage;
    screen: Screen;
    cast: Cast;
    /** The demo has a button of its own for outlines. */
    choosesOutlines: boolean;
    /** Paints at once, for scripted checks. */
    paintsAtOnce: boolean;
}

export class Graphics {
    /** The choices in use. */
    look: Look;
    private readonly options: GameOptions;
    private readonly parts: GraphicsParts;
    private painting: ReturnType<typeof setTimeout> | undefined;

    constructor(options: GameOptions, parts: GraphicsParts) {
        this.options = options;
        this.parts = parts;
        this.look = options.look;
        options.onChange(() => this.apply());
        if (options.preset !== 'automatic' || parts.paintsAtOnce) {
            this.apply();
            this.paintTiles();
        }
    }

    /** Paints the park's tiles at the chosen size, if they aren't already. */
    paintTiles(): void {
        clearTimeout(this.painting);
        this.parts.park.setTiles(TILES[this.look.surface]);
    }

    private apply(): void {
        const { cast, choosesOutlines, paintsAtOnce, park, screen, stage: { sun } } = this.parts;
        const { sharpness: before } = this.look;
        const { look } = this.options;
        this.look = look;
        cast.detail.look = look;
        if (choosesOutlines) {
            cast.detail.outlines = look.outlines;
        }
        park.setScenery(look.scenery === 'reduced');
        park.setShadows(look.shadows !== 'off');
        if (look.sharpness !== before) {
            screen.setSharpness(look.sharpness ?? undefined);
        }
        sun.castShadow = look.shadows === 'full';
        if (!sun.castShadow && sun.shadow.map) {
            sun.shadow.map.dispose();
            sun.shadow.map = null;
        }
        clearTimeout(this.painting);
        if (paintsAtOnce) {
            this.paintTiles();
        } else {
            this.painting = setTimeout(() => this.paintTiles(), PAINT_AFTER);
        }
    }
}
