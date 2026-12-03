import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Job Hunter Agent for Meghashree Tack",
  description: "Collects, grades and applies to jobs — twice a day.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="bg-orbs" aria-hidden>
          <span className="orb o1" />
          <span className="orb o2" />
          <span className="orb o3" />
        </div>
        {children}
      </body>
    </html>
  );
}
