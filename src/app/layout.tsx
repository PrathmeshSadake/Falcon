import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PropsWithChildren } from "react";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "Falcon",
  description: "AI GitHub PR Reviewer",
};

export default async function RootLayout({ children }: PropsWithChildren) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/");
  return (
    <html lang='en' className={cn("h-full", "font-sans", inter.variable)}>
      <TooltipProvider>
        <body className='min-h-full flex flex-col'>{children}</body>
      </TooltipProvider>
    </html>
  );
}
