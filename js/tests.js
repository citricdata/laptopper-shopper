import { calculatePrice } from "./pricing.js";
import { scoreBuild } from "./scoring.js";
import { defaultBuild } from "./state.js";

// only prints if condition is false
console.assert(calculatePrice(defaultBuild()) === 270, "default build should cost 270");

console.assert(scoreBuild(defaultBuild()).score === 100, "default build score shuld be 100");

const balanced = {
    cpu: "cpu-i5-13420h",
    gpu: "gpu-4060",
    ram: "ram-16",
    storage: "ssd-512",
    display: "disp-fhd60",
};
console.assert(scoreBuild(balanced).score === 100, "balanced should be 100");

const notB = {
    cpu: "cpu-i3-1315u",
    gpu: "gpu-4080",
    ram: "ram-8",
    storage: "ssd-256",
    display: "disp-fhd60",
};
console.assert(scoreBuild(notB).score < 40, "not balanced, should score low");