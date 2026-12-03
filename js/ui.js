// parts database
import { PARTS } from "./data.js";
// part changer & build holder
import { state, setPart } from "./state.js";
// price calculator
import { calculatePrice } from "./pricing.js";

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
    priceEl.textContent = `$${calculatePrice(state.build)}`;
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
