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
        default: return; //not our key, levae alone
    }
    event.preventDefault();
    applyView();
}

/* auto spin */
let spinning = false;
let lastTime = 0;

function tick(time) {
    if (!spinning) return;

    const sec = (time - lastTime) / 1000;
    lastTime = time;
    if (!drag?.started) view.ry += spin_degrees_per_second * sec;

    applyView();
    requestAnimationFrame(tick);
}

function setSpinning(on) {
    spinning = on;
    spinBtn.setAttribute("aria-pressed", String(on));
    if (on ) {
        lastTime = performance.now();
        requestAnimationFrame(tick);
    }
}

/* selecting part */
function highlightSlot(slot) {
    for (const part of laptopEl.querySelectorAll("[data-slot]")) {
        part.classList.toggle("is-selected", part.dataset.slot === slot);
    }
}

// clicking part sends focus to dropdown in taskbar
function handleSceneClick(event) {
    if (justDragged) return;
    const part = event.target.closest("[data-slot]");
    if (!part) return;
    document.querySelector(`select[data-type="${part.dataset.slot}"]`)?.focus();
}


// focus works in both directions
function handleFocusIn(event) {
    const { type, slot } = event.target.dataset ?? {};
    highlightSlot(type ?? slot ?? null);
}

/* keeps model in sync with build */
function updateChip(slot, part) {
    const el = $(`[data-slot="${slot}"]`);
    el.style.setProperty("--tier", part.tier);
    el.querySelector(".part-name").textContext = part.name;
    el.setAttribute("aria-label", `${el.dataset.label}: ${part.name}. Select to change.`);
}

function updateRam(ram) {
    const sticks = ram.gb <= 8 ? 1 : 2; // if its 8 gb only 1 stick
    const perStick = ram.gb / sticks;

    laptopEl.querySelectorAll(".stick").forEach((stick, index) => {
        const filled = index < sticks;
        stick.classList.toggle("filled", filled);
        stick.textContent = filled ? `RAM ${perStick} GB` : "empty slot";
    });

    const el = $(`[data-slot="ram"]`);
    el.setAttribute("aria-label", `${el.dataset.label}: ${ram.name}. Select to change.`);
}

function updateStorage(storage) {
    // one mem chip per double of capacity
    // logic: 256 -> 1, 512 -> 2, 1tb -> 3, 2tb -> 4, et.c
    const chipCount = Math.round(Math.log2(storage.gb / 256)) + 1; // crazy moment using log in js wow
    const el = $(`[data-slot="storage"]`);

    el.querySelector(".chips").innerHTML = "<i></i>".repeat(chipCount);
    el.querySelector(".part-name").textContext = storage.name;
    el.setAttribute("aria-label", `${el.dataset.label}: ${storage.name}. Select to change`);
}

function updateDisplay(display) {
    const el = $('[data-slot="display"]');
    el.querySelector(".part-name").textContent = display.name;
    el.querySelector(".part-meta").textContent = `${display.hz} Hz, needs GPU tier ${display.gpuDemand}+`;
    // cool add: higher demand panel gets a finer pixel grid...
    el.style.setProperty("--px", `${Math.round(20 - display.gpuDemand * 2.6)}px`);
    el.setAttribute("aria-label", `${el.dataset.label}: ${display.name}. Select to change.`);
}

const Sev_rank = {warn: 1, bad: 2};

// colors each part based on the worst finding involving it?
// yeah thatll work
function markProblems(findings) {
    const worst = {};

    for (const finding of findings) {
        if (finding.penalty === 0 || !(finding.severity in Sev_rank)) continue;

        for (const slot of finding.involves ?? []) {
            const current = Sev_rank[worst[slot]] ?? 0;
            if (current < Sev_rank[finding.severity]) worst[slot] = finding.severity;
        }
    }

    for (const el of laptopEl.querySelectorAll("[data-slot]")) {
        el.classList.toggle("has-bad", worst[el.dataset.slot] === "bad");
        el.classList.toggle("has-warn", worst[el.dataset.slot] === "warn");
    }
}

// called by uijs on every change, update existing elements. no rebuild
export function updateScene(build, result) {
    const { cpu, gpu, ram, storage, display } = resolveBuild(build);
    const watts = estimateWatts(build);

    updateChip("cpu", cpu);
    updateChip("gpu", gpu);
    updateRam(ram);
    updateStorage(storage);
    updateDisplay(display);
    markProblems(result.findings);

    // random feature. if build takes more power, then faster fan
    const fanSec = Math.max(0.35, 2.6 - watts / 130); // i love plugging in random numbers
    laptopEl.style.setProperty("--fan-speed", `${fanSec.toFixed(2)}s`);

    // update text in html based on changes
    document.getElementById("tb-watts").textContent = `${watts} W`;
    // calc price
    document.getElementById("tb-price").textContent = `$${calculatePrice(build)}`;
    document.getElementById("tb-score").textContent = `${result.score}/100`;
}

/* wiring */
export function initScene() {
    applyView();

    sceneEl.addEventListener("pointerdown", handlePointerDown);
    sceneEl.addEventListener("pointermove", handlePointerMove);
    sceneEl.addEventListener("pointerup", handlePointerUp);
    sceneEl.addEventListener("pointercancel", handlePointerUp);
    sceneEl.addEventListener("wheel", handleWheel, {passive: false});
    sceneEl.addEventListener("keydown", handleKeydown);
    sceneEl.addEventListener("click", handleSceneClick);

    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("focusout", () => highlightSlot(null));

    explodeBut.addEventListener("click", () => {
       const exploded = laptopEl.dataset.exploded !== "true";
       laptopEl.dataset.exploded = String(exploded);
       explodeBut.setAttribute('aria-pressed', String(exploded));
    });

    spinBut.addEventListener("click", () => setSpinning(!spinning));

    resetViewBut.addEventListener("click", () => {
        Object.assign(view, defaultView());
        applyView();
    });

    lidInput.addEventListener("input", () => {
        laptopEl.style.setProperty("--tilt", `${lidInput.value}deg`);
    });
}