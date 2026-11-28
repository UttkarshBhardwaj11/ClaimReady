/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["unpdf", "mammoth", "pg"],
};

export default nextConfig;
