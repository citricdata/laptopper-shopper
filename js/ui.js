// parts database
import { PARTS } from "./data.js";
// part changer & build holder
import { state, setPart, replaceBuild, buildsEqual, pinBuild, clearPin } from "./state.js";
// price calculator
import { calculatePrice } from "./pricing.js";
// scoring
import { scoreBuild } from "./scoring.js";
// storage
import {saveBuild, loadBuild} from "./storage.js";
import {syncURL, readBuildFromURL} from "./share.js";
// presets
import { PRESETS } from "./presets.js";
// compare
import {compareBuilds} from "./compare.js";
// scene
import {initScene, updateScene} from "./scene.js";


const LABELS = {
    cpu: "CPU",
    gpu: "GPU",
    ram: "Memory",
    storage: "Storage",
    display: "Display",
};

// get elements from index
const slotsEl = document.getElementById("slots");
const priceEl = document.getElementById("price");
const findingsEl = document.getElementById("findings");
const gaugeEl = document.getElementById("gauge");
const gaugeValueEl = document.getElementById("gauge-value");
const scoreLabelEl = document.getElementById("score-label");
const copyBut = document.getElementById("copy-link");
const resetBut = document.getElementById("reset-build");
const presetsEl = document.getElementById("presets");
const pinBut = document.getElementById("pin-build");
const clearPinBut = document.getElementById("clear-pin");
const compareOutputEl = document.getElementById("compare-output");

// makes dropdowns, runs on startup
function renderSlots() {
    slotsEl.innerHTML = Object.entries(PARTS).map(([type, options]) => `
        <label class = "slot">
            <span class = "slot-label">${LABELS[type]}</span>
            <select data-type="${type}">
                ${options.map((part) => `
                    <option value = "${part.id}" ${part.id === state.build[type] ? "selected" : ""}>
                        ${part.name} ($${part.price})
                    </option>
                `).join("")}
            </select>
        </label>
    `).join("");
}

// builds preset buttons on startup
function renderPresets() {
    presetsEl.innerHTML = PRESETS.map((preset) =>`
        <button type = "button" class = "preset" data-preset-id = "${preset.id}" aria-pressed = "false" title = "${preset.label}">
            ${preset.name}
        </button>
    `).join("");
}

// updates existing buttons instead of rebuilding
function updatePresetHighlight() {
    for (const button of presetsEl.querySelectorAll("[data-preset-id]")) {
        const preset = PRESETS.find((p) => p.id === button.dataset.presetId);
        button.setAttribute("aria-pressed", String(buildsEqual(preset.build, state.build)));
    }
}

// one list item per finding
function renderFindings(findings) {
    findingsEl.innerHTML = findings.map((finding) => {
        const costsPoints = finding.penalty > 0;
        return  `
            <li class = "finding finding-${finding.severity}">
                <div class = "finding-head">
                    <span>${finding.message}</span>
                    ${costsPoints ? `<strong>-${finding.penalty}</strong>`: ""}
                </div>
                ${costsPoints ? `
                    <div class = "bar">
                        <div class = "bar-fill" style="width: ${finding.penalty}%"></div>
                    </div>
                ` : ""}
            </li>
        `;
    }).join("");
}

// change between two versins, for compare featur
function formatChange(value, prefix = "") {
    if (value === 0) return "no change";
    return `${value > 0 ? "+" : "-"}${prefix}${Math.abs(value)}`;
}

function renderFindingList(title, findings) {
    if (findings.length === 0) return "";
    return `
        <h3>${title}</h3>
        <ul>
            ${findings.map((finding) => `
                <li>${finding.message}</li>
            `).join("")}
        </ul>
    `;
}

// comparison table with innerHTML
function renderCompare() {
    const hasPin = state.pinned !== null;
    clearPinBut.hidden = !hasPin;

    if (!hasPin) {
        // provide opportunity
        compareOutputEl.innerHTML = `<p class = "muted">Pin a build, change parts, and compare</p>`;
        return;
    }

    const result = compareBuilds(state.pinned, state.build);

    compareOutputEl.innerHTML = `
        <table class = "compare-table">
            <thead>
                <tr>
                    <th scope = "col">Part</th>
                    <th scope = "col">Pinned</th>
                    <th scope = "col">Current</th>
                </tr>
            </thead>
            <tbody>
                ${result.rows.map((row) => `
                    <tr class = "${row.changed ? "changed" : ""}">
                        <th scope = "row">${LABELS[row.type]}</th>
                        <td>${row.before}</td>
                        <td>${row.after}</td>
                    </tr>    
                `).join("")}
                <tr>
                    <th scope = "row">Price</th>
                    <td>$${result.price.before}</td>
                    <td>$${result.price.after} (${formatChange(result.priceChange, "$")})</td>
                </tr>
                <tr>
                    <th scope = "row">Score</th>
                    <td>${result.score.before}</td>
                    <td>${result.score.after} (${formatChange(result.scoreChange)})</td>
                </tr>
            </tbody>
        </table>
        ${renderFindingList("Fixed", result.fixed)}
        ${renderFindingList("New problems", result.introduced)}
    `;
}

// runs every time there's a change
function renderSummary () {
    const result = scoreBuild(state.build);
    const {score, label, findings} = result;

    // display the price
    priceEl.textContent = `$${calculatePrice(state.build)}`;

    // css gets gauge from js
    gaugeEl.style.setProperty("--score", score);
    gaugeEl.dataset.level = label.toLowerCase();
    gaugeValueEl.textContent = score;
    scoreLabelEl.textContent = `Compatibility ${score}/100: ${label}`;

    renderFindings(findings);
    updatePresetHighlight();
    renderCompare();
    updateScene(state.build, result);
}

function renderAll() {
    renderSlots();
    renderSummary();
}

// persisting build
function persist() {
    saveBuild(state.build);
    syncURL(state.build);
}

// one listener to handle all dropdowns
function handleSlotChange(event) {
    const { type } = event.target.dataset;
    if (!type) return;

    setPart(type, event.target.value);
    persist();
    // update the price
    renderSummary();
}

// one listener to handle all preset buttons
function handlePresetClick(event) {
    const button = event.target.closest("[data-preset-id]");
    if(!button) return;

    const preset = PRESETS.find((p) => p.id === button.dataset.presetId);
    replaceBuild(preset.build);
    persist();
    renderAll();
}

// handle pin function
function handlePin() {
    pinBuild();
    renderCompare();
}

// handle clear the pin
function handleClearPin() {
    clearPin();
    renderCompare();
    pinBut.focus();
}

// briefly swap text, then restore
function flashButton(button, text) {
    button.dataset.label ??= button.textContent;
    button.textContent = text;
    setTimeout(()=> {
        button.textContent = button.dataset.label;
    }, 1500);
}

async function handleCopyLink() {
    try {
        await navigator.clipboard.writeText(window.location.href);
        flashButton(copyBut, "Copied!");
    } catch {
        flashButton(copyBut, "Copy failed");
    }
}

function handleReset() {
    // clear all
    replaceBuild(null);
    // perisst & rereneder
    persist();
    renderAll();
}

export function initUI() {
    // priority: link, then last saved build, then defaults
    replaceBuild(readBuildFromURL() ?? loadBuild());
    //make sure address bar matches the correct build
    syncURL(state.build);

    renderPresets();
    renderAll();
    initScene();

    slotsEl.addEventListener("change", handleSlotChange);
    presetsEl.addEventListener("click", handlePresetClick);
    pinBut.addEventListener("click", handlePin);
    clearPinBut.addEventListener("click", handleClearPin);
    copyBut.addEventListener("click", handleCopyLink);
    resetBut.addEventListener("click", handleReset);
}
