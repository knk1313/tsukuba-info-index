import type { Metadata } from "next";
import "./admin.css";
import "./admin-site.css";
import { SITE } from "@/site";

export const metadata: Metadata = {
  title: `管理画面 | ${SITE.name}`,
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return <div className="admin">{children}</div>;
}
