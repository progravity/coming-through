// What the page shows while someone plays: how far they've walked, their bumps, and how to play for the first few seconds.
import type { Player } from '../player/player.ts';

/** Milliseconds the hint stays for, unless they start walking first. */
const HINT_FOR = 9000;

export class PlayDisplay {
    private readonly tally: HTMLElement;
    private readonly hint: HTMLElement;
    private hiding: ReturnType<typeof setTimeout> | undefined;

    constructor(tally: HTMLElement, hint: HTMLElement) {
        this.tally = tally;
        this.hint = hint;
    }

    show(player: Player): void {
        this.tally.hidden = false;
        this.hint.hidden = false;
        clearTimeout(this.hiding);
        this.hiding = setTimeout(() => this.hideHint(), HINT_FOR);
        this.update(player);
    }

    update({ bumps, meters }: Player): void {
        this.tally.textContent = `${Math.round(meters)} m, ${bumps} ${bumps === 1 ? 'bump' : 'bumps'}`;
    }

    hideHint(): void {
        this.hint.hidden = true;
    }

    hide(): void {
        this.tally.hidden = true;
        this.hideHint();
    }
}
