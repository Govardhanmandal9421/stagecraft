/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
        display: ['"Space Grotesk"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "monospace"],
      },
      colors: {
        canvas: "#FAF9F5",
        ink: "#0F172A",
        accent: {
          DEFAULT: "#E11D48",
          hover: "#BE123C",
          soft: "#FFF1F2",
        },
      },
    },
  },
  plugins: [],
};
