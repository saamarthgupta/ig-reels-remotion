import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// A relative base lets the same build run at the root or under a GitHub Pages sub-path.
export default defineConfig({ base: "./", plugins: [react()] });
