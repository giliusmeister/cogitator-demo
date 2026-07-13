import http from "node:http";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "./app";

describe("server health endpoint", () => {
  let server: http.Server;
  let baseUrl = "";

  beforeAll(async () => {
    const app = createApp(false, { testMode: true });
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

  it("returns ok status", async () => {
    const response = await fetch(`${baseUrl}/health`);
    const data = (await response.json()) as {
      status: string;
      time: string;
    };

    expect(response.status).toBe(200);
    expect(data.status).toBe("ok");
    expect(new Date(data.time).toString()).not.toBe("Invalid Date");
  });
});
