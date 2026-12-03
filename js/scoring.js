// new engine to score everything, total the penalties
import { getPart } from "./data.js";

// turn things into full part object
function resolveBuild(build) {
    return Object.fromEntries(
        Object.entries(build).map(([type, id]) => [type, getPart(type, id)])
    );
}

const RAM_TARGET_BY_GPU = {1: 8, 2:16, 3: 16, 4: 32, 5: 32}; // TEST VALUES, must be changed soon

// assuming extra watts for everything not modeled
const SYSTEM_BASE_WATTS = 15;

// either returns null or finding
// severities, bad, warn, info
const rules = [
    {
        id: "cpu-gpu-balance",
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
    }
]