import { initUI } from "./ui.js";
import {calculatePrice} from "./pricing.js";
import { defaultBuild } from "./state.js";

// only prints if condition is false
console.assert(calculatePrice(defaultBuild()) === 270, "default build should cost 270");

initUI();