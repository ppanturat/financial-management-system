import type { Metadata } from "next";
import { Poppins, Prompt } from "next/font/google";
import { AuthProvider } from "@/components/auth-provider";
import "./globals.css";

// DESIGN.md: Poppins for Latin, Prompt for Thai; weights 400, 500, 600.
const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const prompt = Prompt({
  variable: "--font-prompt",
  subsets: ["thai"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Financial Management System",
  description: "Quotations, invoices and receipts",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${poppins.variable} ${prompt.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
