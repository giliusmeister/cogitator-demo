import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

function parsePort(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function stripCrossorigin(): import("vite").Plugin {
  return {
    name: "strip-crossorigin",
    enforce: "post",
    transformIndexHtml(html) {
      return html.replace(/ crossorigin/g, "");
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const appHost = env.APP_HOST || "127.0.0.1";
  const appPort = parsePort(env.APP_PORT, 4173);

  return {
    plugins: [react(), stripCrossorigin()],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes("firebase/app") || id.includes("firebase/auth") || id.includes("firebase/firestore")) {
              return "firebase-vendor";
            }
            if (id.includes("node_modules/react") || id.includes("node_modules/react-dom")) {
              return "react-vendor";
            }
          },
        },
      },
    },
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
