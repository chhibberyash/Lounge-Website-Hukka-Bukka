/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack(config, { isServer }) {
    if (isServer) config.externals.push(/^firebase-admin\//);
    return config;
  },
};

module.exports = (phase) => ({
  ...nextConfig,
  distDir: phase === "phase-development-server" ? ".next-dev" : ".next",
});
