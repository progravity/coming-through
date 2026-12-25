// Node has no canvas, so this stands in for one: it writes down everything drawn, with the path, the styles that count
// for it, and the clips and moves in force. Two paintings with the same list come out the same.

const FILL = ['fillStyle', 'globalAlpha'];
const STROKE = ['strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'dash', 'globalAlpha'];

/** The styles that change how each kind of drawing looks. */
const DRAWINGS: Record<string, string[]> = {
    fill: FILL,
    stroke: STROKE,
    fillRect: FILL,
    strokeRect: STROKE,
    fillText: [...FILL, 'font', 'textAlign', 'textBaseline'],
    drawImage: ['globalAlpha'],
};

interface State {
    styles: Record<string, unknown>;
    /** Clips, translations and transforms so far. */
    frame: string[];
}

export interface Recording {
    context: CanvasRenderingContext2D;
    drawn: string[];
}

export function recordingCanvas(): Recording {
    const drawn: string[] = [];
    const saved: State[] = [];
    let state: State = { styles: {}, frame: [] };
    let path: string[] = [];
    const canvas = { width: 1024, height: 1024 };

    const call = (name: string, args: unknown[]) => {
        const text = `${name}(${args.map((arg) => (arg === canvas ? 'canvas' : String(arg))).join()})`;
        if (name === 'save') {
            saved.push({ styles: { ...state.styles }, frame: [...state.frame] });
        } else if (name === 'restore') {
            state = saved.pop()!;
        } else if (name === 'setLineDash') {
            state.styles.dash = args[0];
        } else if (name === 'setTransform') {
            state.frame = [text];
        } else if (name === 'translate') {
            state.frame.push(text);
        } else if (name === 'clip') {
            state.frame.push(`clip ${path.join(' ')}`);
        } else if (name === 'beginPath') {
            path = [];
        } else if (name === 'createLinearGradient') {
            const stops: unknown[] = [];
            // written out with the styles of whatever is filled with it
            return { gradient: args, stops, addColorStop: (...stop: unknown[]) => stops.push(stop) };
        } else if (name in DRAWINGS) {
            const shape = name === 'fill' || name === 'stroke' ? path : [];
            const styles = DRAWINGS[name].map((style) => state.styles[style]);
            drawn.push([text, ...shape, JSON.stringify(styles), ...state.frame].join(' '));
        } else {
            path.push(text);
        }
        return undefined;
    };

    const context = new Proxy({}, {
        get: (_target, name: string) => (name === 'canvas' ? canvas : (...args: unknown[]) => call(name, args)),
        set: (_target, name: string, value: unknown) => {
            state.styles[name] = value;
            return true;
        },
    });
    return { context: context as CanvasRenderingContext2D, drawn };
}
