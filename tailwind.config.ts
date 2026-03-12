import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#f7f7f5",
        ink: "#151515",
        accent: "#0f766e",
        muted: "#6b7280"
      }
    }
  },
  plugins: []
};

export default config;
