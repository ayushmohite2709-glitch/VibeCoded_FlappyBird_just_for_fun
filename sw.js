const CACHE_NAME = "flappy-ambavane-v2";
const CACHE_PREFIX = "flappy-ambavane-";
const APP_ROOT = new URL("./", self.location.href);
const appURL = (path) => new URL(path, APP_ROOT).href;

const CORE_ASSETS = [
    "./",
    "./index.html",
    "./manifest.webmanifest",
    "./icon.svg"
].map(appURL);

const OPTIONAL_ASSETS = [
    "./ambavane-bird.png",
    "./ambavane-bird.jpg",
    "./ambavane-bird.jpeg",
    "./move-on-spray.png",
    "./move-on-spray.jpg",
    "./move-on-spray.jpeg"
].map(appURL);

self.addEventListener("install", (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);

        // These files are required for the game shell.
        await cache.addAll(CORE_ASSETS);

        // Cache whichever character and spray image files are present.
        await Promise.all(OPTIONAL_ASSETS.map(async (url) => {
            try {
                const response = await fetch(url, { cache: "reload" });
                if (response.ok) {
                    await cache.put(url, response);
                }
            } catch (_) {
                // Missing optional image formats won't prevent installation.
            }
        }));

        await self.skipWaiting();
    })());
});

self.addEventListener("activate", (event) => {
    event.waitUntil((async () => {
        const names = await caches.keys();

        await Promise.all(names
            .filter((name) =>
                name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME
            )
            .map((name) => caches.delete(name)));

        await self.clients.claim();
    })());
});

self.addEventListener("fetch", (event) => {
    const request = event.request;
    const requestURL = new URL(request.url);

    if (request.method !== "GET" || requestURL.origin !== self.location.origin) {
        return;
    }

    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);

        // Try the network first for pages, falling back to the cached game.
        if (request.mode === "navigate") {
            try {
                const response = await fetch(request);
                if (response.ok) {
                    try {
                        await cache.put(request, response.clone());
                    } catch (_) { }
                }
                return response;
            } catch (_) {
                return (
                    await cache.match(request, { ignoreSearch: true }) ||
                    await cache.match(appURL("./index.html")) ||
                    await cache.match(appURL("./"))
                ) || new Response("Open the game online once to cache it.", {
                    status: 503,
                    headers: { "Content-Type": "text/plain; charset=utf-8" }
                });
            }
        }

        // Serve cached images and app files when possible.
        const cached = await cache.match(request, { ignoreSearch: true });
        if (cached) return cached;

        try {
            const response = await fetch(request);
            if (response.ok) {
                try {
                    await cache.put(request, response.clone());
                } catch (_) { }
            }
            return response;
        } catch (_) {
            return new Response("This file is not available offline.", {
                status: 504,
                headers: { "Content-Type": "text/plain; charset=utf-8" }
            });
        }
    })());
});