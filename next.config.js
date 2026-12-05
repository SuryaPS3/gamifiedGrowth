/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Server Actions are stable in Next.js 15
  },
  // Ensure Node.js runtime for bcryptjs and web-push (not Edge)
  serverExternalPackages: ["bcryptjs", "web-push"],
};

module.exports = nextConfig;
