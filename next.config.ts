import type { NextConfig } from "next";
const config: NextConfig = {
  // The handbook files are read at runtime, so ship them with these routes.
  outputFileTracingIncludes: {
    "/more/handbook": ["./content/**"],
    "/api/handbook": ["./content/**"],
  },
};
export default config;
