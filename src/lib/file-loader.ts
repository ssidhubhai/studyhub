import { LruCache } from './lru-cache';
import type { FileCacheRecord } from './db';

export interface ManifestFileLike {
  id?: string;
  filename?: string;
  path?: string;
  updatedAt?: string | number;
  version?: string | number;
  title?: string;
}

export interface FileCacheStorage {
  getCachedFile: (filename: string) => Promise<FileCacheRecord | null>;
  putCachedFile: (record: FileCacheRecord) => Promise<void>;
  deleteCachedFile?: (filename: string) => Promise<void>;
  clearFileCache?: () => Promise<void>;
}

export interface StudyFileLoaderOptions {
  memoryCache?: LruCache<string, { version: string; data: unknown }>;
  storage?: FileCacheStorage | null;
  fetcher?: typeof fetch;
  now?: () => number;
}

const DEFAULT_MEMORY_CACHE_SIZE = 10;
const defaultMemoryCache = new LruCache<string, { version: string; data: unknown }>(
  DEFAULT_MEMORY_CACHE_SIZE,
);
const defaultInFlight = new Map<string, Promise<unknown>>();

export function computeManifestItemVersion(item: ManifestFileLike | null | undefined): string {
  if (!item) return '1';
  const raw = item.updatedAt ?? item.version ?? item.id ?? '1';
  const normalized = String(raw).trim();
  return normalized || '1';
}

export function resolveStudyFileKey(item: ManifestFileLike | null | undefined): string {
  if (!item) return '';
  let raw = String(item.path || item.filename || '').trim();
  if (!raw) return '';
  raw = raw.replace(/\\/g, '/').replace(/^\/+/, '');
  if (raw.startsWith('./')) raw = raw.slice(2);
  if (raw.startsWith('public/')) raw = raw.slice('public/'.length);
  if (raw.startsWith('files/')) raw = raw.slice('files/'.length);
  raw = raw.replace(/^\/+/, '');
  if (!raw || raw.includes('..') || raw.includes('?') || raw.includes('#')) {
    return '';
  }
  return raw;
}

export function buildStudyFileUrl(fileKey: string, version: string): string {
  const safePath = fileKey
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return `./files/${safePath}?v=${encodeURIComponent(version)}`;
}

function resolveDefaultStorage(): FileCacheStorage | null {
  if (typeof window === 'undefined') return null;
  const db = (window as unknown as { StudyHubDB?: FileCacheStorage }).StudyHubDB;
  if (!db || typeof db.getCachedFile !== 'function' || typeof db.putCachedFile !== 'function') {
    return null;
  }
  return db;
}

export function createStudyFileLoader(options: StudyFileLoaderOptions = {}) {
  const memoryCache =
    options.memoryCache ||
    new LruCache<string, { version: string; data: unknown }>(DEFAULT_MEMORY_CACHE_SIZE);
  const inFlight = new Map<string, Promise<unknown>>();
  const getStorage = (): FileCacheStorage | null =>
    options.storage === undefined ? resolveDefaultStorage() : options.storage;
  const getNow = options.now || (() => Date.now());
  const getFetcher = (): typeof fetch => options.fetcher || fetch;

  async function loadStudyFile<T = unknown>(manifestItem: ManifestFileLike): Promise<T> {
    const fileKey = resolveStudyFileKey(manifestItem);
    if (!fileKey) {
      throw new Error('Invalid study file path.');
    }
    const version = computeManifestItemVersion(manifestItem);

    // 1. Check in-memory LRU cache first
    const memHit = memoryCache.get(fileKey);
    if (memHit && memHit.version === version) {
      return memHit.data as T;
    }

    // 2. Check IndexedDB fileCache (version-safe)
    const storage = getStorage();
    if (storage) {
      try {
        const cached = await storage.getCachedFile(fileKey);
        if (cached && cached.version === version && cached.data !== undefined) {
          memoryCache.set(fileKey, { version, data: cached.data });
          return cached.data as T;
        }
      } catch {
        // Ignore IndexedDB read failures and fall through to network fetch
      }
    }

    // 3. Deduplicate concurrent network fetches for the same file + version
    const flightKey = `${fileKey}::${version}`;
    const existingFlight = inFlight.get(flightKey);
    if (existingFlight) {
      return existingFlight as Promise<T>;
    }

    const fetchPromise = (async () => {
      const url = buildStudyFileUrl(fileKey, version);
      const res = await getFetcher()(url, { cache: 'default' });
      if (!res.ok) {
        throw new Error(`Could not load study file (HTTP ${res.status}).`);
      }
      const data = await res.json();
      memoryCache.set(fileKey, { version, data });
      if (storage) {
        try {
          await storage.putCachedFile({
            filename: fileKey,
            version,
            data,
            cachedAt: getNow(),
          });
        } catch {
          // Ignore quota or write errors so the loaded file still works
        }
      }
      return data as T;
    })();

    inFlight.set(flightKey, fetchPromise);
    try {
      return await fetchPromise;
    } finally {
      inFlight.delete(flightKey);
    }
  }

  async function writeStudyFileCache(manifestItem: ManifestFileLike, data: unknown): Promise<void> {
    const fileKey = resolveStudyFileKey(manifestItem);
    if (!fileKey) return;
    const version = computeManifestItemVersion(manifestItem);
    memoryCache.set(fileKey, { version, data });
    const storage = getStorage();
    if (storage) {
      try {
        await storage.putCachedFile({
          filename: fileKey,
          version,
          data,
          cachedAt: getNow(),
        });
      } catch {
        // Ignore quota errors
      }
    }
  }

  async function evictStudyFileCache(manifestItem: ManifestFileLike | string): Promise<void> {
    const fileKey =
      typeof manifestItem === 'string'
        ? resolveStudyFileKey({ path: manifestItem })
        : resolveStudyFileKey(manifestItem);
    if (!fileKey) return;
    memoryCache.delete(fileKey);
    const storage = getStorage();
    if (storage && typeof storage.deleteCachedFile === 'function') {
      try {
        await storage.deleteCachedFile(fileKey);
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  function clearMemoryCache(): void {
    memoryCache.clear();
  }

  return {
    loadStudyFile,
    writeStudyFileCache,
    evictStudyFileCache,
    clearMemoryCache,
    memoryCache,
  };
}

const sharedLoader = createStudyFileLoader({ memoryCache: defaultMemoryCache });

export const loadStudyFile = <T = unknown>(manifestItem: ManifestFileLike): Promise<T> =>
  sharedLoader.loadStudyFile<T>(manifestItem);

export const writeStudyFileCache = (
  manifestItem: ManifestFileLike,
  data: unknown,
): Promise<void> => sharedLoader.writeStudyFileCache(manifestItem, data);

export const evictStudyFileCache = (manifestItem: ManifestFileLike | string): Promise<void> =>
  sharedLoader.evictStudyFileCache(manifestItem);

export function clearStudyFileMemoryCache(): void {
  sharedLoader.clearMemoryCache();
  defaultInFlight.clear();
}
