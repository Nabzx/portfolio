import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // this project sits inside a parent folder that has its own package-lock.json;
  // pin the root so Turbopack doesn't walk up and pick that one up
  turbopack: { root: path.resolve(import.meta.dirname) },
};

export default nextConfig;
