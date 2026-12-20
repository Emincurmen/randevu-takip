import type { Metadata } from "next";
import {
  Fira_Code,
  Fira_Sans,
  Inter,
  Open_Sans,
  Plus_Jakarta_Sans,
  Poppins, Geist } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { DEFAULT_THEME_CONFIG } from "@/lib/theme";
import "./globals.css";
import { cn } from "@/lib/utils";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

const firaSans = Fira_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-fira-sans",
  display: "swap",
});

const firaCode = Fira_Code({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-fira-code",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

const poppins = Poppins({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const openSans = Open_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-open-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "RandevuTakip — Akıllı Randevu ve Müşteri Yönetimi",
    template: "%s | RandevuTakip",
  },
  description:
    "Çok kiracılı işletmeler için randevu takvimi, müşteri CRM, ekip yetkilendirme ve analitik platformu.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const fontVars = [
    firaSans.variable,
    firaCode.variable,
    plusJakartaSans.variable,
    poppins.variable,
    inter.variable,
    openSans.variable,
  ].join(" ");

  return (
    <html
      lang="tr"
      className={cn(fontVars, "font-sans", geist.variable)}
      data-palette={DEFAULT_THEME_CONFIG.palette}
      data-font={DEFAULT_THEME_CONFIG.fontFamily}
      data-font-scale={DEFAULT_THEME_CONFIG.fontScale}
      data-radius={DEFAULT_THEME_CONFIG.radius}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <ThemeProvider initialTheme={DEFAULT_THEME_CONFIG}>
          <TooltipProvider>
            {children}
            <Toaster position="bottom-right" richColors closeButton />
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
