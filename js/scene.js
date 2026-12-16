import {resolveBuild, estimateWatts} from "./scoring.js";
import {calculatePrice} from "./pricing.js";

const sceneEl = document.getElementById("scene");
const laptopEl = document.getElementById("laptop");
const explodeBut = document.getElementById("toggle-explode");
const spinBut = document.getElementById("toggle-spin");
const resetViewBut = document.getElementById("reset-view");
const lidInput = document.getElementById("lid");

const Rx_limits = [-88, 10];
const Zoom_limits = [.35, 1.8];
const drag_threshold = 5; // num pixels before click = drag
const degrees_per_pixel = .4;
const spin_degrees_per_second = 20;
const key_step = 5;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// find something inside the laptop
const $ = (selector) => laptopEl.querySelector(selector);

/* camera */
function defaultView() {
    const fit = Math.min(sceneEl.clientWidth / 800, sceneEl.clientHeight / 760);
    return { rx: -26, ry: -32, zoom: clamp(fit, .35, .95)};
}
const view = defaultView();

function applyView() {
    laptopEl.style.setProperty("--rx", `${view.rx}deg`);
    laptopEl.style.setProperty("--ry", `${view.ry}deg`);
    laptopEl.style.setProperty("--zoom", view.zoom);
}

/* dragging */
let drag = null; // {x, y, started} while pointer is down
let justDragged = false; //{swallows click following dragged}

function handlePointerDown(event) {
    if (event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, started: false};
}

function handlePointerMove(event) {
    if (!drag) return;

    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;

    if (!drag.started) {
        if (Math.hypot(dx, dy) < drag_threshold) return;
        // then we take over the pointer. plain clicks still work.
        drag.started = true;
        sceneEl.setPointerCapture(event.pointerId);
        sceneEl.classList.add("is-dragging");
    }

    view.ry += dx * degrees_per_pixel;
    view.rx = clamp(view.rx - dy * degrees_per_pixel, ...Rx_limits);
    drag.x = event.clientX;
    drag.y = event.clientY;
    applyView();
}

function handlePointerUp() {
    if (drag?.started) {
        justDragged = true;
        setTimeout(() => {justDragged = false; }, 0);
    }
    drag = null;
    sceneEl.classList.remove("is-dragging");
}

/* zoom and keyboard */
function handleWheel(event) {
    event.preventDefault();
    // exponential. each notch is same percentage
    view.zoom = clamp(view.zoom * Math.exp(-event.deltaY * .001), ...Zoom_limits);
    applyView();
}

function handleKeydown( event) {
    switch(event.key) {
        case "ArrowLeft": view.ry -= key_step; break;
        case "ArrowRight": view.ry += key_step; break;
        case "ArrowUp": view.rx = clamp(view.rx + key_step, ...Rx_limits); break;
        case "ArrowDown": view.rx=clamp(view.rx - key_step, ...Rx_limits); break;
        case "+":
        case "=": view.zoom=clamp(view.zoom *1.1, ...Zoom_limits); break;
        case "-": view.zoom=clamp(view.zoom / 1.1, ...Zoom_limits); break;
        /* WORK IN PROGRESS */

    }
}