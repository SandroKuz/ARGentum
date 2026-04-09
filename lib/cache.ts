/**
 * In-memory LRU cache with TTL.
 * Zero external dependencies — built on Map (insertion-order preserved).
 *
 * Usage:
 *   const cache = new LruCache<string, Product[]>({ max: 500, ttl: 60_000 });
 *   cache.set("products:entrance", rows);
 *   cache.get("products:entrance"); // returns rows or undefined if expired/evicted
 *   cache.del("products:entrance"); // explicit invalidation after mutation
 *   cache.clear();                  // flush all (use after bulk import)
 *
 * Design notes:
 *  - O(1) get/set/del via Map
 *  - LRU eviction: delete oldest entry when `max` is exceeded
 *  - TTL enforced lazily on read (no setInterval overhead)
 *  - Thread-safe in Node single-thread model
 */

interface Entry<V> { value: V; expiresAt: number; }

export interface CacheOptions {
  /** Max number of entries before LRU eviction. Default: 500 */
  max?: number;
  /** Time-to-live in milliseconds. Default: 30 000 (30s) */
  ttl?: number;
}

export class LruCache<K, V> {
  private map = new Map<K, Entry<V>>();
  private max: number;
  private ttl: number;

  // Stats for monitoring
  hits = 0;
  misses = 0;

  constructor(opts: CacheOptions = {}) {
    this.max = opts.max ?? 500;
    this.ttl = opts.ttl ?? 30_000;
  }

  get(key: K): V | undefined {
    const entry = this.map.get(key);
    if (!entry) { this.misses++; return undefined; }
    if (Date.now() > entry.expiresAt) {
      this.map.delete(key);
      this.misses++;
      return undefined;
    }
    // Move to end (most-recently-used)
    this.map.delete(key);
    this.map.set(key, entry);
    this.hits++;
    return entry.value;
  }

  set(key: K, value: V, ttl?: number): void {
    if (this.map.has(key)) this.map.delete(key); // refresh position
    // Evict LRU if at capacity
    if (this.map.size >= this.max) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    this.map.set(key, { value, expiresAt: Date.now() + (ttl ?? this.ttl) });
  }

  del(key: K): void { this.map.delete(key); }

  /** Delete all keys that match a prefix string */
  delPrefix(prefix: string): void {
    for (const k of this.map.keys()) {
      if (String(k).startsWith(prefix)) this.map.delete(k);
    }
  }

  clear(): void { this.map.clear(); }

  get size() { return this.map.size; }

  stats() {
    const total = this.hits + this.misses;
    return { hits: this.hits, misses: this.misses, hitRate: total ? this.hits / total : 0, size: this.size };
  }
}

// ─── Singleton caches ─────────────────────────────────────────────────────

/** Catalog data: products lists, manufacturers, product by id */
export const catalogCache = new LruCache<string, unknown>({
  max: 300,
  ttl: 60_000,  // 60 seconds — stale-while-revalidate pattern
});

/** Short-lived: AR recent feed, analytics summaries */
export const feedCache = new LruCache<string, unknown>({
  max: 50,
  ttl: 10_000,  // 10 seconds
});
