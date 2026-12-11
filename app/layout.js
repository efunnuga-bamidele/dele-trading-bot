import "@fontsource-variable/instrument-sans";
import "./globals.css";

export const metadata = { title: "Dele's Trading", description: "Personal trading assistant" };
export const viewport = { width: "device-width", initialScale: 1, themeColor: "#13233a" };

export default function RootLayout({ children }) {
  return (
    <html lang="en-GB">
      <body>{children}</body>
    </html>
  );
}
