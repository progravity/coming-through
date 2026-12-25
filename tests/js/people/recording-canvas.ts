// Node has no canvas, so this stands in for one: it writes down everything drawn, with the colors, line styles and clips
// in force at the time. Two paintings with the same list come out the same.

const STYLES = ['fillStyle', 'strokeStyle', 'lineWidth', 'globalAlpha', 'lineCap', 'lineJoin', 'font', 'textAlign', 'textBaseline', 'dash'];
const DRAWS = new Set(['fill', 'stroke', 'fillRect', 'strokeRect', 'fillText', 'drawImage', 'clip']);

export interface Recording {
    context: CanvasRenderingContext2D;
    drawn: string[];
}

export function recordingCanvas(): Recording {
    const drawn: string[] = [];
    const saved: Record<string, unknown>[] = [];
    let state: Record<string, unknown> = {};
    const canvas = { width: 1024, height: 1024 };

    const call = (name: string, args: unknown[]) => {
        if (name === 'save') { saved.push({ ...state }); }
        if (name === 'restore') { state = saved.pop() ?? {}; }
        if (name === 'setLineDash') { state.dash = args[0]; }
        const styles = DRAWS.has(name) ? JSON.stringify(STYLES.map((style) => state[style])) : '';
        drawn.push(`${name}(${args.map((arg) => (arg === canvas ? 'canvas' : String(arg))).join()})${styles}`);
    };

    const context = new Proxy({}, {
        get: (_target, name: string) => (name === 'canvas' ? canvas : (...args: unknown[]) => call(name, args)),
        set: (_target, name: string, value: unknown) => {
            state[name] = value;
            return true;
        },
    });
    return { context: context as CanvasRenderingContext2D, drawn };
}
