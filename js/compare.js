import { PARTS, getPart } from "./data.js";
import { calculatePrice } from "./pricing.js";
import { scoreBuild } from "./scoring.js";

// only findings with penalty should count
function problemsOf(result) {
    return result.findings.filter((finding) => finding.penalty > 0);
}

// two builds in, description of the difference out
export function compareBuilds(before, after) {
    const scoreBefore = scoreBuild(before);
    const scoreAfter = scoreBuild(after);
    const priceBefore = calculatePrice(before);
    const priceAfter = calculatePrice(after);

    const problemsBefore = problemsOf(scoreBefore);
    const problemsAfter = problemsOf(scoreAfter);
    const idsBefore = new Set(problemsBefore.map((finding) => finding.ruleId));
    const idsAfter = new Set(problemsAfter.map((finding) => finding.ruleId));

    return {
        rows: Object.keys(PARTS).map((type) => ({
            type,
            before: getPart(type, before[type]).name,
            after: getPart(type, after[type]).name,
            changed: before[type] !== after [type],
        })),
        price: {before: priceBefore, after: priceAfter},
        score: {before: scoreBefore.score, after: scoreAfter.score},
        priceChange: priceAfter - priceBefore,
        scoreChange: scoreAfter.score - scoreBefore.score,
        fixed: problemsBefore.filter((finding) => !idsAfter.has(finding.ruleId)),
        introduced: problemsAfter.filter((finding) => !idsBefore.has(finding.ruleId)),
    };
}