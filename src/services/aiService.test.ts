import { afterEach, describe, expect, it, vi } from "vitest";

import { aiProviderRetryStatusEvent } from "../ai/providers/openAiCompatibleProvider";
import { aiService } from "./aiService";

describe("aiService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("retries 429 responses in server mode and emits retry status events", async () => {
    const windowStub = Object.assign(new EventTarget(), {
      setTimeout,
      clearTimeout,
      location: { origin: "http://localhost" },
    });
    vi.stubGlobal("window", windowStub);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        text: async () => "rate limited",
        headers: {
          get: (name: string) => (name.toLowerCase() === "retry-after" ? "0" : null),
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: { answer: "ok" },
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const eventListener = vi.fn();
    window.addEventListener(aiProviderRetryStatusEvent, eventListener as EventListener);

    try {
      const result = await aiService.chat<{ text: string }, { answer: string }>({
        provider: "deepseek",
        model: "deepseek-v4-flash",
        systemPrompt: "system",
        userPrompt: "user",
        input: { text: "hello" },
      });

      expect(result).toEqual({ answer: "ok" });
      expect(fetchMock).toHaveBeenCalledTimes(2);

      const details = eventListener.mock.calls.map(
        ([event]) => (event as CustomEvent).detail as { phase: string; attempt: number; provider: string },
      );

      expect(details.some((detail) => detail.phase === "retrying" && detail.attempt === 1 && detail.provider === "deepseek")).toBe(true);
      expect(details.at(-1)).toMatchObject({ phase: "idle", provider: "deepseek" });
    } finally {
      window.removeEventListener(aiProviderRetryStatusEvent, eventListener as EventListener);
    }
  });
});
