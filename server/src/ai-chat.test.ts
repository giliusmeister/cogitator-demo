import http from "node:http";

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { createApp } from "./app";

function postJson(url: string, body: unknown) {
  return new Promise<{ statusCode: number; headers: http.IncomingHttpHeaders; body: unknown }>((resolve, reject) => {
    const target = new URL(url);
    const payload = JSON.stringify(body);

    const request = http.request(
      {
        hostname: target.hostname,
        port: target.port,
        path: target.pathname,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
        },
      },
      (response) => {
        let raw = "";

        response.setEncoding("utf8");
        response.on("data", (chunk) => {
          raw += chunk;
        });
        response.on("end", () => {
          resolve({
            statusCode: response.statusCode ?? 0,
            headers: response.headers,
            body: JSON.parse(raw),
          });
        });
      },
    );

    request.on("error", reject);
    request.write(payload);
    request.end();
  });
}

describe("server ai chat endpoint", () => {
  let server: http.Server;
  let baseUrl = "";
  const originalEnv = {
    DEEPSEEK_BASE_URL: process.env.DEEPSEEK_BASE_URL,
    DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY,
    OPENROUTER_BASE_URL: process.env.OPENROUTER_BASE_URL,
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
    AI_PROXY_MAX_RETRIES: process.env.AI_PROXY_MAX_RETRIES,
    AI_PROXY_RETRY_DELAY_MS: process.env.AI_PROXY_RETRY_DELAY_MS,
  };

  beforeAll(async () => {
    const app = createApp(true, { testMode: true });
    server = http.createServer(app);

    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => {
        const address = server.address();
        if (!address || typeof address === "string") {
          throw new Error("Failed to resolve test server address");
        }
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env.DEEPSEEK_BASE_URL = originalEnv.DEEPSEEK_BASE_URL;
    process.env.DEEPSEEK_API_KEY = originalEnv.DEEPSEEK_API_KEY;
    process.env.OPENROUTER_BASE_URL = originalEnv.OPENROUTER_BASE_URL;
    process.env.OPENROUTER_API_KEY = originalEnv.OPENROUTER_API_KEY;
    process.env.AI_PROXY_MAX_RETRIES = originalEnv.AI_PROXY_MAX_RETRIES;
    process.env.AI_PROXY_RETRY_DELAY_MS = originalEnv.AI_PROXY_RETRY_DELAY_MS;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
    });
  });

  it("proxies a deepseek request with the expected payload and returns text content", async () => {
    process.env.DEEPSEEK_BASE_URL = "https://deepseek.example/api/";
    process.env.DEEPSEEK_API_KEY = "deepseek-test-key";

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: "Mocked AI reply" } }],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await postJson(`${baseUrl}/api/ai/chat`, {
        provider: "deepseek",
        model: "deepseek-v4-flash",
        systemPrompt: "You are a CBT assistant",
        userPrompt: "Analyze the entry",
        input: { mood: "tense", note: "weekend planning" },
        responseFormat: "text",
        temperature: 0.4,
    });

    expect(response.statusCode).toBe(200);
    expect(response.body).toEqual({
      success: true,
      data: "Mocked AI reply",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://deepseek.example/api/chat/completions",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Content-Type": "application/json",
          Authorization: "Bearer deepseek-test-key",
        }),
      }),
    );

    const [, requestInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(requestInit.body)) as {
      model: string;
      temperature: number;
      messages: Array<{ role: string; content: string }>;
      response_format?: { type: string };
    };

    expect(body.model).toBe("deepseek-v4-flash");
    expect(body.temperature).toBe(0.4);
    expect(body.response_format).toBeUndefined();
    expect(body.messages).toEqual([
      { role: "system", content: "You are a CBT assistant" },
      {
        role: "user",
        content: 'Analyze the entry\n\nINPUT:\n{\n  "mood": "tense",\n  "note": "weekend planning"\n}',
      },
    ]);
  });

  it("proxies an openrouter request with json response format and parses returned json", async () => {
    process.env.OPENROUTER_BASE_URL = "https://openrouter.example/v1/";
    process.env.OPENROUTER_API_KEY = "openrouter-test-key";

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: '{"summary":"ok","score":3}' } }],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await postJson(`${baseUrl}/api/ai/chat`, {
        provider: "openrouter",
        model: "openrouter/custom-model",
        systemPrompt: "Return JSON only",
        userPrompt: "Summarize",
        input: ["a", "b"],
        responseFormat: "json",
    });

    expect(response.statusCode).toBe(200);
    expect(response.body).toEqual({
      success: true,
      data: { summary: "ok", score: 3 },
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://openrouter.example/v1/chat/completions",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Content-Type": "application/json",
          Authorization: "Bearer openrouter-test-key",
          "HTTP-Referer": "https://cogitator.local",
          "X-Title": "Cogitator",
        }),
      }),
    );

    const [, requestInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(requestInit.body)) as {
      response_format?: { type: string };
    };

    expect(body.response_format).toEqual({ type: "json_object" });
  });

  it("returns 500 when upstream provider responds with an error status", async () => {
    process.env.DEEPSEEK_BASE_URL = "https://deepseek.example/api/";
    process.env.DEEPSEEK_API_KEY = "deepseek-test-key";

    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: async () => "provider exploded",
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await postJson(`${baseUrl}/api/ai/chat`, {
      provider: "deepseek",
      userPrompt: "Analyze failure",
      input: { item: 1 },
    });

    expect(response.statusCode).toBe(500);
    expect(response.body).toEqual({
      success: false,
      error: "AI error: 500 provider exploded",
    });
  });

  it("returns 429 and forwards retry-after when upstream provider is rate limited", async () => {
    process.env.DEEPSEEK_BASE_URL = "https://deepseek.example/api/";
    process.env.DEEPSEEK_API_KEY = "deepseek-test-key";
    process.env.AI_PROXY_MAX_RETRIES = "0";

    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      text: async () => "rate limit",
      headers: {
        get: (name: string) => (name.toLowerCase() === "retry-after" ? "7" : null),
      },
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await postJson(`${baseUrl}/api/ai/chat`, {
      provider: "deepseek",
      userPrompt: "Analyze throttling",
      input: { item: 3 },
    });

    expect(response.statusCode).toBe(429);
    expect(response.headers["retry-after"]).toBe("7");
    expect(response.body).toEqual({
      success: false,
      error: "AI error: 429 rate limit",
    });
  });

  it("retries 429 responses and succeeds on a later attempt", async () => {
    process.env.DEEPSEEK_BASE_URL = "https://deepseek.example/api/";
    process.env.DEEPSEEK_API_KEY = "deepseek-test-key";
    process.env.AI_PROXY_MAX_RETRIES = "2";
    process.env.AI_PROXY_RETRY_DELAY_MS = "1";

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        text: async () => "rate limit",
        headers: {
          get: () => "0",
        },
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        text: async () => "rate limit",
        headers: {
          get: () => "0",
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: "Recovered after retry" } }],
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const response = await postJson(`${baseUrl}/api/ai/chat`, {
      provider: "deepseek",
      userPrompt: "Retry please",
      input: { item: 4 },
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(response.statusCode).toBe(200);
    expect(response.body).toEqual({
      success: true,
      data: "Recovered after retry",
    });
  });

  it("returns 500 when upstream provider responds without message content", async () => {
    process.env.OPENROUTER_BASE_URL = "https://openrouter.example/v1/";
    process.env.OPENROUTER_API_KEY = "openrouter-test-key";

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: {} }],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await postJson(`${baseUrl}/api/ai/chat`, {
      provider: "openrouter",
      userPrompt: "Analyze empty response",
      input: { item: 2 },
    });

    expect(response.statusCode).toBe(500);
    expect(response.body).toEqual({
      success: false,
      error: "AI returned empty content",
    });
  });
});
