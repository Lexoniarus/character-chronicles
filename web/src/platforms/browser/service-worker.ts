/// <reference lib="webworker" />
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { setCacheNameDetails } from 'workbox-core';
import { application } from './ApplicationIdentity.ts';
import { registerRoute } from 'workbox-routing';
import { packageCachePrefix } from './PackageStore';
declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string }>;
};
setCacheNameDetails({ prefix: application.shellCachePrefix });

const packagePath = new URL(`${application.packageDirectory}/`, self.registration.scope)
  .pathname;
precacheAndRoute(self.__WB_MANIFEST, {
  // Keep the launcher navigation distinct from the cached offline entry.
  ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^install$/, /^diagnostics$/],
});
cleanupOutdatedCaches();
// Shell-only takeover: never reload clients. Each running app continues using
// its immutable package UUID; the new shell is used on the next navigation.
self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
registerRoute(
  ({ url }) =>
    url.origin === self.location.origin && url.pathname.startsWith(packagePath),
  async ({ request, url }) => {
    const id = url.pathname.slice(packagePath.length).split('/')[0];
    if (!id || !/^[a-f0-9-]{36}$/.test(id))
      return new Response('Invalid package', { status: 400 });
    const cache = await caches.open(packageCachePrefix + id);
    return (
      (await cache.match(request)) ??
      new Response('Package file missing', { status: 404 })
    );
  },
);
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
// The installed runtime is never a network fallback. Missing offline files fail
// visibly rather than silently mixing a different application's package version.
