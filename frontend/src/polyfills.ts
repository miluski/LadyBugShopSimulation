const browserGlobal = globalThis as typeof globalThis & { global?: typeof globalThis };

if (!browserGlobal.global) {
  browserGlobal.global = browserGlobal;
}
