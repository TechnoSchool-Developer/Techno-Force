/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: "#0F2744",
          blue: "#2563EB",
          dark: "#0F172A",
          slate: "#1E293B",
          light: "#F8FAFC",
          green: "#16A34A",
          red: "#DC2626",
          amber: "#D97706",
        },
      },
    },
  },
  plugins: [],
};
