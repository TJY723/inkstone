import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.NODE_ENV === "production" ? ".next-build" : ".next",
  // `npm run build` 会先独立运行严格 typecheck；随后跳过 Next 内部重复的类型 worker，
  // 避免部分 Windows Node 22/24 环境在中文路径中触发原生进程崩溃。
  typescript: {
    ignoreBuildErrors: process.env.NEXT_SKIP_BUILD_TYPECHECK === "1"
  },
  experimental: {
    serverActions: { bodySizeLimit: "10mb" }
  }
};

export default nextConfig;
