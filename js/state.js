import { PARTS } from "./data.js";

// default build, should be first item in list
export function defaultBuild() {
    return Object.fromEntries(
        Object.entries(PARTS).map(([type, options]) => [type, options[0].id])
    );
}

// turns any input into a valid build
// known categories kept, others fallback to default
export function sanitizeBuild(thing) {
    const clean = defaultBuild();
    if (typeof thing !== "object" || thing === null) return clean;

    for (const [type, options] of Object.entries(PARTS)) {
        if (options.some((part) => part.id === thing[type])) {
            clean[type] = thing[type];
        }
    }
    return clean;
}

// can change, but it is the state
export const state = {
    build: defaultBuild(),
    pinned: null, //saved copy to compare against
};

// if two setups have the exact same build
export function buildsEqual(a, b) {
    return Object.keys(PARTS).every((type) => a[type] === b[type]);
}

// copy build
export function pinBuild() {
    state.pinned = { ...state.build };
}
export function clearPin() {
    state.pinned = null;
}

// changes parts
export function setPart(type, id) {
    state.build[type] = id;
}

// replaces whole build (loading from URL / reset)
export function replaceBuild(thing) {
    state.build = sanitizeBuild(thing);
}