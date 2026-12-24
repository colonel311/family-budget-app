import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          '"SF Pro Text"',
          '"SF Pro Display"',
          '"Segoe UI"',
          "Roboto",
          "Helvetica",
          "Arial",
          "sans-serif",
        ],
      },
      colors: {
        canvas: "#f6f7f9",
        ink: {
          DEFAULT: "#1a1f2e",
          muted: "#5c6478",
        },
        surface: {
          DEFAULT: "#f6f7f9",
          card: "#ffffff",
          subtle: "#f6f7f9",
        },
        border: {
          DEFAULT: "#e2e8f0",
          strong: "#64748b",
        },
        accent: "#1a1f2e",
        focus: "#2563eb",
        warning: {
          DEFAULT: "#92400e",
          bg: "#fffbeb",
        },
        positive: {
          DEFAULT: "#166849",
          bg: "#e8f5f0",
        },
        destructive: {
          DEFAULT: "#c03530",
          bg: "#fcecea",
        },
        health: {
          green: "#1b7f5a",
          "green-text": "#166849",
          "green-bg": "#e8f5f0",
          red: "#c03530",
          "red-bg": "#fcecea",
        },
        chart: {
          inflow: "#1b7f5a",
          outflow: "#c03530",
          net: "#1a1f2e",
          target: "#2563eb",
          neutral: "#64748b",
        },
      },
    },
  },
  plugins: [],
};
export default config;
