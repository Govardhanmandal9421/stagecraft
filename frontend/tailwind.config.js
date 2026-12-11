/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Poppins"', "system-ui", "sans-serif"],
        display: ['"Poppins"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
      colors: {
        canvas: "#FAF9F5",
        ink: "#0F172A",
        accent: {
          DEFAULT: "#ffb21e",
          hover: "#ffc145",
          ink: "#111111",
          disabled: "#8a8a90",
        },
        stage: {
          black: "#000000",
          surface: "#161617",
          pass: "#16171b",
          dialog: "#1c1c1e",
          nav: "#101012",
          text: "#f5f5f7",
          muted: "#a1a1a6",
          light: "#fbfbfd",
          "light-text": "#1d1d1f",
          "light-muted": "#6e6e73",
          focus: "#2997ff",
        },
      },
      transitionTimingFunction: {
        stage: "cubic-bezier(.16, 1, .3, 1)",
      },
      borderRadius: {
        btn: "10px",
        card: "22px",
        modal: "24px",
        pass: "28px",
      },
    },
  },
  plugins: [],
};
