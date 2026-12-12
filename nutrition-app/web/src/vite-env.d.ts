/// <reference types="vite/client" />
declare const __BUILD_ID__: string;
declare module 'virtual:pwa-register' { export function registerSW(o?: { immediate?: boolean; onRegisteredSW?: (url: string, r?: ServiceWorkerRegistration) => void }): (reload?: boolean) => Promise<void>; }
