import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { mockApiPlugin } from "./server/mockApiPlugin";

export default defineConfig({
  plugins: [react(), mockApiPlugin()],
  server: {
    port: 5173
  }
});
