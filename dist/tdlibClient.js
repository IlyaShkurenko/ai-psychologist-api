export class TdlibClient {
    config;
    requestTimeoutMs;
    constructor(config) {
        this.config = config;
        this.requestTimeoutMs = config.requestTimeoutMs ?? 12000;
    }
    async createSession() {
        return this.request("/sessions", {
            method: "POST",
        });
    }
    async resumeSession(sessionId) {
        return this.request("/sessions/resume", {
            method: "POST",
            body: JSON.stringify({ sessionId }),
        });
    }
    async getSession(sessionId) {
        return this.request(`/sessions/${sessionId}`);
    }
    async destroySession(sessionId) {
        await this.request(`/sessions/${sessionId}`, { method: "DELETE" });
    }
    async submitPhone(sessionId, phoneNumber) {
        return this.request(`/sessions/${sessionId}/auth/phone`, {
            method: "POST",
            body: JSON.stringify({ phoneNumber }),
        });
    }
    async startQrAuthentication(sessionId) {
        return this.request(`/sessions/${sessionId}/auth/qr`, {
            method: "POST",
        });
    }
    async submitCode(sessionId, code) {
        return this.request(`/sessions/${sessionId}/auth/code`, {
            method: "POST",
            body: JSON.stringify({ code }),
        });
    }
    async submitPassword(sessionId, password) {
        return this.request(`/sessions/${sessionId}/auth/password`, {
            method: "POST",
            body: JSON.stringify({ password }),
        });
    }
    async listChats(sessionId, limit = 100) {
        const result = await this.request(`/sessions/${sessionId}/chats?limit=${limit}`);
        return result.chats;
    }
    async getChatHistory(sessionId, chatId, limit, fromMessageId) {
        const params = new URLSearchParams({ limit: String(limit) });
        if (fromMessageId) {
            params.set("fromMessageId", String(fromMessageId));
        }
        const result = await this.request(`/sessions/${sessionId}/chats/${chatId}/history?${params.toString()}`);
        return result.messages;
    }
    async getChatHistoryByDate(sessionId, chatId, startTs, endTs) {
        const result = await this.request(`/sessions/${sessionId}/chats/${chatId}/history-by-date?startTs=${startTs}&endTs=${endTs}`);
        return result.messages;
    }
    async getMessagesByIds(sessionId, chatId, ids) {
        const result = await this.request(`/sessions/${sessionId}/chats/${chatId}/messages/by-ids`, {
            method: "POST",
            body: JSON.stringify({ ids }),
        });
        return result.messages;
    }
    async request(path, init) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.requestTimeoutMs);
        let response;
        try {
            response = await fetch(`${this.config.baseUrl}${path}`, {
                ...init,
                headers: {
                    "Content-Type": "application/json",
                    ...(init?.headers ?? {}),
                },
                signal: controller.signal,
            });
        }
        catch (error) {
            if (error instanceof Error && error.name === "AbortError") {
                throw new Error(`TDLib request timeout after ${this.requestTimeoutMs}ms`);
            }
            throw error;
        }
        finally {
            clearTimeout(timeoutId);
        }
        const payload = (await response.json().catch(() => null));
        if (!response.ok) {
            throw new Error(payload?.error ?? `TDLib request failed (${response.status})`);
        }
        return payload;
    }
}
