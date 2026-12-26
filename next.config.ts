import type { NextConfig } from "next";

/** Set to the folder the site is served from, such as "/cadence", to write plain files for a static host. */
const folder = process.env.PUBLISH_UNDER;

const nextConfig: NextConfig = {
  ...(folder && { output: "export", basePath: folder, trailingSlash: true }),
  allowedDevOrigins: ["127.0.0.1"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
