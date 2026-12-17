import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        k: {
          bg: "#08090A",
          bg2: "#0E1012",
          card: "#14171A",
          card2: "#1B1F24",
          border: "#262B32",
          text: "#F8FAFC",
          muted: "#94A3B8",
          dim: "#64748B",
          brand: "#10B981",
          mint: "#1CE09A",
          warn: "#F59E0B",
          danger: "#EF4444",
          info: "#38BDF8",
        },
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        glow: "0 0 0 1px rgba(16,185,129,.25), 0 0 24px -4px rgba(28,224,154,.35)",
      },
    },
  },
  plugins: [],
} satisfies Config;
