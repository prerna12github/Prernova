import { resolve } from "path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        admin: resolve(__dirname, "admin.html"),
        widget: resolve(__dirname, "widget.html"),
        preview: resolve(__dirname, "widget-preview.html"),
      },
    },
    outDir: "dist",
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:8000",
      "/health": "http://127.0.0.1:8000",
      "/admin/login": "http://127.0.0.1:8000",
      "/admin/logout": "http://127.0.0.1:8000",
      "/admin/me": "http://127.0.0.1:8000",
    },
  },
});
