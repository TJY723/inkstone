import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "法则书房｜长篇玄幻小说创作系统",
  description: "本地优先的世界书、人物状态、法则网络与长篇一致性管理工具。"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
