import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Parlementoscope — Observer l'activité parlementaire",
  description: "Observatoire citoyen de l'activité des députés de l'Assemblée nationale française."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body>{children}</body></html>;
}
