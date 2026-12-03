// parts database
import { PARTS } from "./data.js";
// part changer & build holder
import { state, setPart } from "./state.js";
// price calculator
import { calculatePrice } from "./pricing.js";
// scoring
import { scoreBuild } from "./scoring.js";

const scoreEl = document.getElementById("score");
const findingsEl = document.getElementById("findings");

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

// runs every time there's a change
function rendersummary () {
    const {score, label, findings} = scoreBuild(state.build);

    // display the price
    priceEl.textContent = `Price: $${calculatePrice(state.build)}`;
    // display compatibility score
    scoreEl.textContent = `Compatibility: ${score}/100 (${label})`;
    // display all the findings
    findingsEl.innerHTML = findings.map((finding) => 
        `<li class = "finding finding-${finding.severity}">${finding.message}</li>`)
        .join("");

}

function renderAll() {
    renderSlots();
    rendersummary();
}

// one listener to handle all dropdowns
function handleSlotChange(event) {
    const { type } = event.target.dataset;
    if (!type) return;

    setPart(type, event.target.value);
    // update the price
    rendersummary();
}

export function initUI() {
    renderAll();
    slotsEl.addEventListener("change", handleSlotChange);
}
