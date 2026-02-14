import OpenAI from "openai";
import { z } from "zod";
const analysisResultSchema = z.object({
    summary: z.string(),
    keySignals: z.object({
        redFlags: z.array(z.string()),
        greenFlags: z.array(z.string()),
        patterns: z.array(z.string()),
    }),
    suggestedReplies: z.array(z.string()).min(1).max(3),
    outcomes: z.object({
        ifReply: z.string(),
        ifNoReply: z.string(),
    }),
});
export class OpenAiAnalyzer {
    apiKey;
    model;
    client;
    constructor(apiKey, model) {
        this.apiKey = apiKey;
        this.model = model;
        if (apiKey) {
            this.client = new OpenAI({ apiKey });
        }
    }
    async analyze(args) {
        if (!this.client) {
            const fallback = this.fallbackAnalysis(args);
            return {
                mode: args.mode,
                messageCount: args.messages.length,
                ...fallback,
            };
        }
        const parsed = await this.callOpenAiWithRetry(args);
        return {
            mode: args.mode,
            messageCount: args.messages.length,
            ...parsed,
        };
    }
    async callOpenAiWithRetry(args) {
        const maxAttempts = 3;
        let lastError = null;
        for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
            try {
                return await this.callOpenAi(args);
            }
            catch (error) {
                lastError = error;
                if (attempt < maxAttempts) {
                    await sleep(attempt * 500);
                }
            }
        }
        throw lastError instanceof Error ? lastError : new Error("OpenAI analysis failed");
    }
    async callOpenAi(args) {
        const completion = await this.client.chat.completions.create({
            model: this.model,
            temperature: 0.2,
            response_format: { type: "json_object" },
            messages: [
                {
                    role: "system",
                    content: "You are a dialog behavior analyst. Analyze ONLY provided selected messages. Return concise JSON with keys: summary,keySignals,suggestedReplies,outcomes.",
                },
                {
                    role: "user",
                    content: this.buildUserPrompt(args),
                },
            ],
        });
        const text = completion.choices[0]?.message?.content;
        if (!text) {
            throw new Error("OpenAI returned empty response");
        }
        const parsedJson = JSON.parse(text);
        const parsed = analysisResultSchema.safeParse(parsedJson);
        if (parsed.success) {
            return parsed.data;
        }
        return this.fallbackAnalysis(args);
    }
    buildUserPrompt(args) {
        return JSON.stringify({
            instruction: [
                "Analyze only these selected messages.",
                "Keep response concise and practical.",
                "Include 1-3 suggested reply options.",
                "Respect configuration fields if present.",
            ],
            config: args.config,
            selectedMessages: args.messages.map((message) => ({
                id: message.id,
                senderLabel: message.senderLabel,
                text: message.text,
                timestamp: new Date(message.timestamp).toISOString(),
            })),
        }, null, 2);
    }
    fallbackAnalysis(args) {
        const texts = args.messages.map((message) => message.text.toLowerCase());
        const redFlags = [];
        const greenFlags = [];
        if (texts.some((text) => text.includes("never") || text.includes("always"))) {
            redFlags.push("Absolute language may escalate tension.");
        }
        if (texts.some((text) => text.includes("ignore") || text.includes("fine."))) {
            redFlags.push("Possible withdrawal/avoidance signals.");
        }
        if (texts.some((text) => text.includes("thanks") || text.includes("appreciate"))) {
            greenFlags.push("Presence of appreciation language.");
        }
        if (texts.some((text) => text.includes("can we") || text.includes("let's"))) {
            greenFlags.push("Collaborative framing appears in the dialog.");
        }
        const goal = args.config.goal || "clarify intent and keep tone constructive";
        return {
            summary: `Fallback analysis (OpenAI key missing): ${args.messages.length} messages reviewed with goal to ${goal}.`,
            keySignals: {
                redFlags: redFlags.length ? redFlags : ["No obvious high-risk pattern detected in selected text only."],
                greenFlags: greenFlags.length ? greenFlags : ["No clear positive anchors detected; ask for clarity directly."],
                patterns: args.config.behaviorPatterns.length
                    ? args.config.behaviorPatterns
                    : ["No behavior patterns selected"],
            },
            suggestedReplies: [
                "I want to keep this constructive. Can we clarify what you meant?",
                "I hear you. My goal is to solve this without escalation.",
                "Let’s pause and return with one concrete next step each.",
            ],
            outcomes: {
                ifReply: "A calm, explicit response may reduce ambiguity and de-escalate.",
                ifNoReply: "Silence may reduce short-term conflict but can increase uncertainty.",
            },
        };
    }
}
function sleep(ms) {
    return new Promise((resolve) => {
        setTimeout(resolve, ms);
    });
}
