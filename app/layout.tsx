import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Matra",
  description:
    "Matra checks translated app screens in Hindi, Tamil and Bengali for rendering and translation defects.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
