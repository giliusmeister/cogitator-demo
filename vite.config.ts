import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

function parsePort(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const appHost = env.APP_HOST || "127.0.0.1";
  const appPort = parsePort(env.APP_PORT, 4173);

  return {
    plugins: [react()],
    server: {
      host: appHost,
      port: appPort,
      strictPort: true,
    },
    preview: {
      host: appHost,
      port: appPort,
      strictPort: true,
    },
  };
});
