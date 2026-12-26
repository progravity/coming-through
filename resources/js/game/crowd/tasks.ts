// What someone is doing: one thing at a time, which can be switched. Most people walk or pause as their party decides. Something else
// takes over for a while, and then they go back to what the party is doing by then. person-walk.ts has what each one moves them by.
import type { CrowdPerson } from './person.ts';

/** What a party has its people do. */
export type Usual = 'walk' | 'pause';

/** Stepping aside to let the player through. step-aside.ts decides on it. */
export interface StepAside {
    name: 'aside';
    /** Seconds since they were asked, and how many go by before they do anything. */
    age: number;
    wait: number;
    /** What they do until then, and afterwards. */
    then: Usual;
    /** What their hands were doing. */
    act: CrowdPerson['act'];
    /** How far they step, and once they've begun, where to. */
    byX: number;
    byZ: number;
    x?: number;
    z?: number;
    /** How fast, and which way they face there. */
    speed: number;
    face: number;
    /** The way the player is going. */
    toX: number;
    toZ: number;
    /** How long they stand there, and for how long they have. */
    standFor: number;
    stood: number;
    /** No room to get clear: they make themselves narrow. */
    narrow: boolean;
}

export type Task = { readonly name: Usual } | StepAside;

const USUAL: Record<Usual, Task> = { walk: { name: 'walk' }, pause: { name: 'pause' } };

/** What someone does who has just come to the path. */
export const WALKING_ALONG = USUAL.walk;

export const isPausing = ({ task }: Pick<CrowdPerson, 'task'>): boolean => task.name === 'pause';

/** Someone's party walks on or stops. If they're in the middle of something else, they join in after that. */
export function goWithParty(person: CrowdPerson, usual: Usual): void {
    if (person.task.name === 'aside') {
        person.task.then = usual;
    } else {
        person.task = USUAL[usual];
    }
}

/** Ends whatever they were doing by themselves. */
export function backToUsual(person: CrowdPerson): void {
    const { task } = person;
    if (task.name !== 'aside') { return; }
    person.task = USUAL[task.then];
    person.gaze = null;
    // the party may have found their hands something else to do by now
    person.act ??= task.act;
}
