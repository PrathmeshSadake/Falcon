import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PropsWithChildren } from "react";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "Falcon",
  description: "AI GitHub PR Reviewer",
};

export default function RootLayout({ children }: PropsWithChildren) {
  return (
    <html lang='en' className={cn("h-full", "font-sans", inter.variable)}>
      <TooltipProvider>
        <body className='min-h-full flex flex-col'>{children}</body>
      </TooltipProvider>
    </html>
  );
}
