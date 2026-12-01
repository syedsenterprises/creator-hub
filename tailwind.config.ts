import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#F7F8FA",
        surface: "#FFFFFF",
        ink: "#0F172A",
        muted: "#64748B",
        line: "#E2E8F0",
        accent: {
          DEFAULT: "#4F46E5",
          soft: "#EEF2FF",
          hover: "#4338CA",
        },
        success: { DEFAULT: "#059669", soft: "#ECFDF5" },
        warning: { DEFAULT: "#D97706", soft: "#FFFBEB" },
        danger: { DEFAULT: "#DC2626", soft: "#FEF2F2" },
        info: { DEFAULT: "#0284C7", soft: "#F0F9FF" },
      },
      fontFamily: {
        sans: ["Inter Variable", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(15,23,42,.04)",
        pop: "0 12px 32px -8px rgba(15,23,42,.18), 0 4px 12px -4px rgba(15,23,42,.08)",
      },
      borderRadius: {
        card: "12px",
      },
      fontSize: {
        "2xs": ["11px", { lineHeight: "16px" }],
      },
      keyframes: {
        fadeIn: { from: { opacity: "0" }, to: { opacity: "1" } },
        slideUp: {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        toastIn: {
          from: { opacity: "0", transform: "translateY(10px) scale(.98)" },
          to: { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-400px 0" },
          "100%": { backgroundPosition: "400px 0" },
        },
      },
      animation: {
        fadeIn: "fadeIn 150ms ease-out",
        slideUp: "slideUp 160ms ease-out",
        toastIn: "toastIn 160ms ease-out",
        shimmer: "shimmer 1.4s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
