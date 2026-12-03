import { PARTS } from "./data.js";

// default build, should be first item in list
export function defaultBuild() {
    return Object.fromEntries(
        Object.entries(PARTS).map(([type, options]) => [type, options[0].id])
    );
}

// can change, but it is the state
export const state = {
    build: defaultBuild(),
};

// changes parts
export function setPart(type, id) {
    state.build[type] = id;
}