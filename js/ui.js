// parts database
import { PARTS } from "./data.js";
// part changer & build holder
import { state, setPart, replaceBuild } from "./state.js";
// price calculator
import { calculatePrice } from "./pricing.js";
// scoring
import { scoreBuild } from "./scoring.js";
// storage
import {saveBuild, loadBuild} from "./storage.js";
import {syncURL, readBuildFromURL} from "./share.js";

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

// runs every time there's a change
function rendersummary () {
    const {score, label, findings} = scoreBuild(state.build);

    // display the price
    priceEl.textContent = `$${calculatePrice(state.build)}`;

    gaugeEl.style.setProperty("--score", score);
    gaugeEl.dataset.level = label.toLowerCase();
    gaugeValueEl.textContent = score;
    scoreLabelEl.textContent = `Compatibility ${score}/100: ${label}`;

    renderFindings(findings);
}

function renderAll() {
    renderSlots();
    rendersummary();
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
    rendersummary();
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
        flashButton(copyBut, "Copy faild");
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
    renderAll();

    slotsEl.addEventListener("change", handleSlotChange);
    copyBut.addEventListener("click", handleCopyLink);
    resetBut.addEventListener("click", handleReset);
}
