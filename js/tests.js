import { calculatePrice } from "./pricing.js";
import { scoreBuild, estimateWatts } from "./scoring.js";
import { defaultBuild, sanitizeBuild } from "./state.js";
import { PARTS} from "./data.js";
import {PRESETS} from "./presets.js";
import { compareBuilds } from "./compare.js";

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

// sanitizebuild must never return somthing that crashes the app
console.assert(
    JSON.stringify(sanitizeBuild(null)) === JSON.stringify(defaultBuild()),
    "null falls back to default build"
);

const messy = sanitizeBuild({cpu: "cpu-i9-13900hx", gpu: "<script>alert(1)</script>", oioi: "yes"});
console.assert(messy.cpu === "cpu-i9-13900hx", "valid ids kept");
console.assert(messy.gpu === "gpu-igpu", "invalid ids fall to default");
console.assert(!("hacker" in messy), "unknown categories dropped");

// build survives query string
const roundTrip = Object.fromEntries(new URLSearchParams(new URLSearchParams(balanced).toString()));
console.assert(
    Object.entries(balanced).every(([type, id]) => sanitizeBuild(roundTrip)[type] === id),
    "url round trip keeps build"
)

// every preset references existing parts, and are good (score > 70)
for (const preset of PRESETS) {
    for (const [type, id] of Object.entries(preset.build)) {
        console.assert(
            PARTS[type]?.some((part) => part.id === id),
            `preset "${preset.id}" has an unknown ${type} id: ${id}`
        );
    }
    console.assert(scoreBuild(preset.build).score >= 70, `preset "${preset.id}" should not be a bad build`)
}

// comparing build with itself changes nothing
const same = compareBuilds(balanced, balanced);
console.assert(same.priceChange === 0 && same.priceChange === 0, "self-compare has no change");
console.assert(same.fixed.length === 0 && same.introduced.length === 0, "self-compare has no fixes/improvements");

// balanced to notbalanced breaks, notbalanced to balanced fixes
const worse = compareBuilds(balanced, notB);
console.assert(worse.scoreChange < 0 && worse.introduced.length > 0, "not balanced is worse than balanced");
const better = compareBuilds(notB, balanced);
console.assert(better.fixed.length === worse.introduced.length, "fixed and introduced should be same");

console.assert(estimateWatts(defaultBuild()) === 36, "default build draws 36 W (15 0 6 15)");

// every finding says what part it poitns at, real categories
for (const finding of scoreBuild(notB).findings) {
    console.assert(
        Array.isArray(finding.involves) && finding.involves.length > 0 && finding.involves.every((slot) => slot in PARTS),
        `finding "${finding.ruleId}" needs a valid involves list`
    );
}