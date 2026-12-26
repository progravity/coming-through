// What the page says while something is built: a short message and, when it's known how far along it is, a bar.
import { findElement } from './element.ts';

export class Busy {
    private readonly panel = findElement('busy');
    private readonly message = findElement('busy-message');
    private readonly bar = findElement('busy-bar');
    private readonly fill = findElement('busy-fill');

    /** `share` is how much is done, from 0 to 1. The bar glides there by itself, even while the page is hard at work. */
    show(message: string, share?: number): void {
        this.panel.hidden = false;
        // saying the same again would make screen readers repeat it
        if (this.message.textContent !== message) { this.message.textContent = message; }
        this.bar.hidden = share === undefined;
        if (share === undefined) { return; }
        this.bar.setAttribute('aria-valuenow', String(Math.round(share * 100)));
        this.fill.style.transform = `scaleX(${share})`;
    }

    hide(): void {
        this.panel.hidden = true;
        this.fill.style.transform = 'scaleX(0)';
    }
}
