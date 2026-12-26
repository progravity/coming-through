// What a lab shows is kept in the page's address, so that it can be reloaded, shared as a link, and gone back to.

/** How one lab writes what it shows. Reading never fails: whatever makes no sense becomes something sensible. */
export interface AddressFormat<Shown> {
    read(search: URLSearchParams): Shown;
    write(shown: Shown): Record<string, string>;
}

/** Not about what's shown, but kept when that changes: it's for scripted checks. */
const KEPT = 'test';

export function searchFor<Shown>({ write }: AddressFormat<Shown>, shown: Shown, before = new URLSearchParams()): string {
    const search = new URLSearchParams(write(shown));
    const kept = before.get(KEPT);
    if (kept !== null) { search.set(KEPT, kept); }
    return search.size ? `?${search}` : '';
}

/** A whole number from an address, or `otherwise` if it isn't one from `least` to `most`. */
export function readNumber(text: string | null, { least, most, otherwise }: { least: number; most: number; otherwise: number }): number {
    if (!text || !/^\d{1,9}$/.test(text)) { return otherwise; }
    const number = Number(text);
    return number >= least && number <= most ? number : otherwise;
}

export class Address<Shown> {
    shown: Shown;
    private readonly format: AddressFormat<Shown>;
    private readonly show: (shown: Shown) => void;

    /** `show` is called whenever something else should be shown, but not for what the page opened with. */
    constructor(format: AddressFormat<Shown>, show: (shown: Shown) => void) {
        this.format = format;
        this.show = show;
        this.shown = format.read(new URLSearchParams(location.search));
        // anything that made no sense is put right in the address too
        history.replaceState(null, '', this.link());
        addEventListener('popstate', () => {
            this.shown = format.read(new URLSearchParams(location.search));
            show(this.shown);
        });
    }

    /** Shows something else, which the browser's Back button returns from. */
    go(shown: Shown): void {
        this.shown = shown;
        const link = this.link();
        if (link !== location.pathname + location.search) { history.pushState(null, '', link); }
        this.show(shown);
    }

    private link(): string {
        return location.pathname + searchFor(this.format, this.shown, new URLSearchParams(location.search));
    }
}
