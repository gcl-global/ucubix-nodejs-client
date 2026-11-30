export class SlidingWindowRateLimiter {
  private timestamps: number[] = [];

  constructor(
    private maxRequests: number = 100,
    private readonly windowSeconds: number = 60,
  ) {}

  /** Block until a request slot is available. Returns seconds waited. */
  async waitIfNeeded(): Promise<number> {
    const waited = this.getWaitTime();

    if (waited > 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, waited * 1000));
    }

    this.timestamps.push(Date.now());
    return waited;
  }

  /** Seconds waitIfNeeded() would block right now (0 if a slot is free). */
  getWaitTime(): number {
    this.pruneExpired();

    const excess = this.timestamps.length - this.maxRequests;
    if (excess < 0) return 0;

    // Wait until enough old requests leave the window to free one slot
    const freesSlotAt = this.timestamps[excess]! + this.windowSeconds * 1000;

    return Math.max(0, freesSlotAt - Date.now() + 50) / 1000; // 50ms buffer
  }

  canProceed(): boolean {
    this.pruneExpired();
    return this.timestamps.length < this.maxRequests;
  }

  remaining(): number {
    this.pruneExpired();
    return Math.max(0, this.maxRequests - this.timestamps.length);
  }

  adaptFromServerLimit(serverLimit: number): void {
    if (serverLimit > this.maxRequests) {
      this.maxRequests = serverLimit;
    }
  }

  getMaxRequests(): number {
    return this.maxRequests;
  }

  setMaxRequests(maxRequests: number): void {
    this.maxRequests = Math.max(1, maxRequests);
  }

  getWindowSeconds(): number {
    return this.windowSeconds;
  }

  reset(): void {
    this.timestamps = [];
  }

  private pruneExpired(): void {
    const cutoff = Date.now() - this.windowSeconds * 1000;
    this.timestamps = this.timestamps.filter((ts) => ts > cutoff);
  }
}
