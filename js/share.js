// puts build into address bar
export function syncURL(build) {
    const url = new URL(window.location.href);
    url.search = new URLSearchParams(build).toString();
    history.replaceState(null, "", url);
}

// reads the build back from the address bar
export function readBuildFromURL() {
    // get the url
    const params = new URLSearchParams(window.location.search);
    return params.size > 0 ? Object.fromEntries(params) : null;
}