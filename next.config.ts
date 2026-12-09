import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  devIndicators: false,
  // Orca's SDK loads a WebAssembly core from disk; keep it out of the server bundle.
  serverExternalPackages: ["@orca-so/whirlpools", "@orca-so/whirlpools-core", "@orca-so/whirlpools-client"],
  partialPrefetching: true,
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
