// Saying that something happened, to whoever wants to know. Whoever says it never knows who listens.

/** Hears about one kind of thing. */
export type Listener<T> = (what: Readonly<T>) => void;

/**
 * `Announcements` names each thing that can happen, with what's told about it: only plain values, never anyone or anything of the
 * run itself. Nothing is told until `tell`, once a step is over, so a listener can't get in the middle of one or change how it ends.
 */
export class Announcer<Announcements extends object> {
    private readonly listeners = new Map<keyof Announcements, Set<Listener<never>>>();
    private waiting: (() => void)[] = [];

    /** Listens from now on. Call the result to stop. */
    on<Name extends keyof Announcements>(name: Name, listener: Listener<Announcements[Name]>): () => void {
        const listeners = this.listeners.get(name) ?? new Set();
        this.listeners.set(name, listeners.add(listener));
        return () => { listeners.delete(listener); };
    }

    announce<Name extends keyof Announcements>(name: Name, what: Announcements[Name]): void {
        const listeners = this.listeners.get(name) as Set<Listener<Announcements[Name]>> | undefined;
        if (!listeners?.size) { return; }
        const told = Object.freeze({ ...what });
        for (const listener of listeners) { this.waiting.push(() => listener(told)); }
    }

    /** Tells the listeners what has happened since last time, in order. One that breaks doesn't keep the others, or the game, from going on. */
    tell(): void {
        if (!this.waiting.length) { return; }
        const { waiting } = this;
        this.waiting = [];
        for (const tellOne of waiting) {
            try {
                tellOne();
            } catch (error) {
                console.error(error);
            }
        }
    }
}
