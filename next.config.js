/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Server Actions are stable in Next.js 15
  },
  // Ensure Node.js runtime for bcrypt (not Edge)
  serverExternalPackages: ["bcryptjs"],
};

module.exports = nextConfig;
