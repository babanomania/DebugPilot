import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { mockApiPlugin } from "./server/mockApiPlugin";

export default defineConfig({
  plugins: [tailwindcss(), react(), mockApiPlugin()],
  server: {
    port: 5173
  }
});
