export class SessionRateLimiter {
    windowMs;
    maxRequests;
    state = new Map();
    constructor(windowMs = 60_000, maxRequests = 5) {
        this.windowMs = windowMs;
        this.maxRequests = maxRequests;
    }
    assertWithinLimit(sessionId) {
        const now = Date.now();
        const requests = (this.state.get(sessionId) ?? []).filter((ts) => now - ts < this.windowMs);
        if (requests.length >= this.maxRequests) {
            throw new Error("Too many analysis requests. Please wait a bit and retry.");
        }
        requests.push(now);
        this.state.set(sessionId, requests);
    }
    clear(sessionId) {
        this.state.delete(sessionId);
    }
}
