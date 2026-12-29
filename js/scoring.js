// new engine to score everything, total the penalties
import { getPart } from "./data.js";

// turn things into full part object
export function resolveBuild(build) {
    return Object.fromEntries(
        Object.entries(build).map(([type, id]) => [type, getPart(type, id)])
    );
}

const RAM_TARGET_BY_GPU = {1: 8, 2:16, 3: 16, 4: 32, 5: 32}; // TEST VALUES, must be changed soon

// assuming extra watts for everything not modeled
const SYSTEM_BASE_WATTS = 15;

// add up power draw
function wattsOf({ cpu, gpu, display }) {
    return cpu.tdp + gpu.tdp + display.watts + SYSTEM_BASE_WATTS;
}

export function estimateWatts(build) {
    return wattsOf(resolveBuild(build));
}

// either returns null or finding
// severities, bad, warn, info
const rules = [
    {
        id: "cpu-gpu-balance",
        involves: ["cpu", "gpu"],
        evaluate({ cpu, gpu }) {
            const gap = gpu.tier - cpu.tier;
            if (gap >= 2) {
                return {
                    severity: "bad",
                    penalty: 12 * (gap - 1),
                    message: `Your CPU (${cpu.name}) will bottleneck your GPU (${gpu.name}).`,
                };
            }
            if (gap <= -2) {
                return {
                    severity: "info",
                    penalty: 4 * (-gap -1),
                    message: `Your GPU (${gpu.name}) will bottleneck your CPU (${cpu.name}). Fine for work.`,
                };
            }
            return null;
        },
    },
    {
        id: "ram-capacity",
        involves: ["gpu", "ram"],
        evaluate({gpu, ram}) {
            const target = RAM_TARGET_BY_GPU[gpu.tier];
            if (ram.gb < target) {
                return {
                    severity: "bad",
                    penalty: 20,
                    message: `${ram.name} is below the ${target}GB that a GPU like ${gpu.name} prefers.`,
                };
            }
            // if target prefers 8gb, then it warns witht 32gb, but not at 16gb
            if (ram.gb >= target * 4) {
                return {
                    severity: "info",
                    penalty: 5,
                    message: `${ram.name} is more than a ${gpu.name} build can use.`,
                };
            }
            return null;
        },
    },
    {
        id: "display-gpu",
        involves: ["gpu", "display"],
        evaluate({gpu, display}) {
            const shortfall = display.gpuDemand - gpu.tier;
            if (shortfall > 0) {
                return {
                    severity: shortfall >= 2 ? "bad" : "warn",
                    penalty: 12 * shortfall,
                    message: `${gpu.name} will struggle to drive ${display.name} at full detail.`,
                };
            }
            if (shortfall < 0) {
                return {
                    severity: "info",
                    penalty: 0,
                    message: `${display.name} can't show what ${gpu.name} is capable of. A better display would.`,
                };
            }
            return null;
        },
    },
    {
        id: "storage-size",
        involves: ["storage", "gpu"],
        evaluate({gpu, storage}) {
            if (gpu.tier >= 4 && storage.gb < 512) {
                return { 
                    severity: "warn",
                    penalty: 8,
                    message: `${storage.name} would fill up fast with all the big games that ${gpu.name} could handle.`
                };
            }
            return null;
        },
    },
    {
        id: "power-draw",
        involves: ["cpu", "gpu", "display"],
        evaluate( {cpu, gpu, display}) {
            const watts = wattsOf({cpu, gpu, display});
            const base = `Estimated peak draw: about ${watts} W`;

            if (watts > 280) {
                return {
                    severity: "bad",
                    penalty: 0,
                    message: `${base}. Expect very loud fans and a very short battery life.`
                };
            }
            if (watts > 240) {
                return {
                    severity: "warn",
                    penalty: 0,
                    message: `${base}. This needs a big charger.`,
                };
            }
            return { severity: "info", penalty: 0, message: `${base}.`};
        },
    },
];

function labelFor(score) {
    if (score >= 90) return "Excellent";
    if (score >= 75) return "Good";
    if (score >= 50) return "Questionable";
    return "Poor";
}

// makes score
export function scoreBuild(build) {
    // turn parts into the correct form
    const parts = resolveBuild(build);

    const findings = rules.map((rule) => {
        const result = rule.evaluate(parts);
        return result ? { ruleId: rule.id, involves: rule.involves, ...result } : null;
    }).filter(Boolean);

    const totalPenalty = findings.reduce((sum, finding) => sum + finding.penalty, 0);
    const score = Math.max(0, 100 - totalPenalty);

    return { score, label: labelFor(score), findings };
}