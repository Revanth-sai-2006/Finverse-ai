import type { Config } from "tailwindcss";

/** Theme tokens are CSS variables (space-separated RGB) so light + dark share one class vocabulary. */
const v = (name: string) => `rgb(var(${name}) / <alpha-value>)`;

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: v("--c-canvas"),
        surface: v("--c-surface"),
        raised: v("--c-raised"),
        sunken: v("--c-sunken"),
        fg: v("--c-fg"),
        muted: v("--c-muted"),
        subtle: v("--c-subtle"),
        accent: { DEFAULT: v("--c-accent"), fg: v("--c-accent-fg") },
        brand: { DEFAULT: v("--c-brand"), fg: v("--c-brand-fg") },
        cyan: v("--c-cyan"),
        gold: v("--c-gold"),
        pos: v("--c-pos"),
        neg: v("--c-neg"),
        warn: v("--c-warn"),
        line: "rgb(var(--c-line) / 0.09)",
        "line-strong": "rgb(var(--c-line) / 0.16)",
      },
      borderColor: { DEFAULT: "rgb(var(--c-line) / 0.09)" },
      fontFamily: {
        sans: ["var(--font-inter)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-inter)", "ui-sans-serif", "system-ui", "sans-serif"],
        serif: ["var(--font-display)", "var(--font-inter)", "ui-sans-serif", "sans-serif"],
        mono: ["var(--font-inter)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      fontSize: {
        "2xs": ["11px", { lineHeight: "16px" }],
        xs: ["12px", { lineHeight: "16px" }],
        sm: ["13px", { lineHeight: "20px" }],
        base: ["14px", { lineHeight: "22px" }],
        md: ["15px", { lineHeight: "24px" }],
        lg: ["17px", { lineHeight: "26px" }],
        xl: ["20px", { lineHeight: "28px" }],
        "2xl": ["24px", { lineHeight: "32px" }],
        "3xl": ["30px", { lineHeight: "38px" }],
        "4xl": ["36px", { lineHeight: "44px" }],
        "5xl": ["48px", { lineHeight: "56px" }],
        "6xl": ["60px", { lineHeight: "64px" }],
      },
      boxShadow: {
        e1: "var(--shadow-1)",
        e2: "var(--shadow-2)",
        e3: "var(--shadow-3)",
      },
      transitionTimingFunction: { out: "cubic-bezier(0.2, 0, 0, 1)" },
      keyframes: {
        shimmer: { "100%": { transform: "translateX(100%)" } },
      },
      animation: { shimmer: "shimmer 1.6s infinite" },
    },
  },
  plugins: [],
};
export default config;
