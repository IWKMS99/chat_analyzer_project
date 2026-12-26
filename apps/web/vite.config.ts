import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

export default defineConfig(({ mode }) => {
  const offline = mode === "offline";
  const desktop = mode === "desktop";
  const proxy = { "/api": { target: "http://127.0.0.1:8000", changeOrigin: true } };
  return {
    plugins: [
      desktop && {
        name: "desktop-runtime",
        transformIndexHtml: {
          order: "pre" as const,
          handler: (html: string) => html.replace('<script src="/runtime-config.js"></script>', ""),
        },
      },
      react(),
      offline && {
        name: "no-offline-network",
        transformIndexHtml: {
          order: "pre" as const,
          handler: (html: string) =>
            html
              .replace('<script src="/runtime-config.js"></script>', "")
              .replace(
                "<head>",
                `<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; media-src data: blob:; script-src 'unsafe-inline'; worker-src blob:; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'">`,
              ),
        },
      },
      offline && viteSingleFile(),
    ],
    publicDir: offline || desktop ? false : "public",
    build: {
      license: { fileName: "NOTICES.md" },
      outDir: offline ? "dist-offline" : desktop ? "dist-desktop" : "dist",
    },
    server: { port: 5173, proxy },
    preview: { proxy },
  };
});
