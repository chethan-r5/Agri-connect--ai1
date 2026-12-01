/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "media", // follows the phone/computer setting
  theme: { extend: { colors: { leaf: "#1b5e20", sun: "#f9a825" } } },
  plugins: [],
};
