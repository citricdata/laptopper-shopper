const STORAGE_KEY = "laptopper-shopper:build";

export function saveBuild(build) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(build));
    } catch {
        // if storage is blocked. app still works anyways :)
    }
}

// returns raw object or null. validation in sanitizeBuild
export function loadBuild() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch {
        // corrupted data/
        return null;
    }
}