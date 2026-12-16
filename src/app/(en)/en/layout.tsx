import type { Metadata } from "next";
import { Root } from "../../root";

export const metadata: Metadata = { title: "Vrozhai \u00b7 Field profitability" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Root lang="en">{children}</Root>;
}
