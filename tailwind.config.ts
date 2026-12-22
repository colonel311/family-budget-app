import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: "#1a1f2e",
          muted: "#5c6478",
        },
        surface: {
          DEFAULT: "#f6f7f9",
          card: "#ffffff",
        },
        health: {
          green: "#1b7f5a",
          "green-bg": "#e8f5f0",
          red: "#c03530",
          "red-bg": "#fcecea",
        },
      },
    },
  },
  plugins: [],
};
export default config;