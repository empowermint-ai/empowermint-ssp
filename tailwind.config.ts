import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: "var(--color-bg)",
        card: "var(--color-card)",
        "card-border": "var(--color-card-border)",
        "input-border": "var(--color-input-border)",
        surface: "var(--color-surface)",
        field: "var(--color-field)",
        "text-primary": "var(--color-text-primary)",
        "text-body": "var(--color-text-body)",
        "text-muted": "var(--color-text-muted)",
        line: "var(--color-line)",
        orange: "var(--color-orange)",
        "orange-text": "var(--color-orange-text)",
        done: "var(--color-done)",
        teal: "var(--color-teal)",
        "teal-tint": "var(--color-teal-tint)",
        navy: "var(--color-navy)",
        purple: "var(--color-purple)",
        cream: "var(--color-cream)",
        error: "var(--color-error)",
        "glow-green": "var(--glow-green)",
        "glow-amber": "var(--glow-amber)",
        "glow-red": "var(--glow-red)",
      },
      borderRadius: {
        "neu-lg": "var(--neu-radius-lg)",
        "neu-md": "var(--neu-radius-md)",
        "neu-sm": "var(--neu-radius-sm)",
      },
      fontFamily: {
        heading: ["var(--font-heading)"],
        body: ["var(--font-body)"],
      },
    },
  },
  plugins: [],
};
export default config;
