/**
 * In-memory sliding-window rate limiter.
 */
export class RateLimiter {
  private timestamps: number[] = []

  /** Returns `true` if the request is allowed, `false` if rate-limited. */
  check(maxRequests: number, windowMs: number): boolean {
    const now = Date.now()
    // Prune timestamps outside the window
    this.timestamps = this.timestamps.filter((t) => now - t < windowMs)
    if (this.timestamps.length >= maxRequests) return false
    this.timestamps.push(now)
    return true
  }
}
