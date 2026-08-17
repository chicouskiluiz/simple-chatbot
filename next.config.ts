import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // App puramente estático: `next build` gera HTML/JS em `out/`, sem servidor.
  output: "export",
};

export default nextConfig;
