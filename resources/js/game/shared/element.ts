// Making parts of the page.

/** An element with some of its properties set and others inside it. */
export function element<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
    const made = Object.assign(document.createElement(tag), props);
    made.append(...children);
    return made;
}

/** Part of the page that its view always has. */
export function findElement<E extends HTMLElement = HTMLElement>(id: string): E {
    const found = document.getElementById(id);
    if (!found) { throw new Error(`The page has no #${id}.`); }
    return found as E;
}
