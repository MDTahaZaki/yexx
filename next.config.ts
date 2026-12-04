import type { NextConfig } from "next";
import { networkInterfaces } from "node:os";

// Opening the dev server from a phone means loading http://<this PC's LAN IP>:3000.
// Next.js blocks dev-only resources (HMR, dev chunks) for any host other than
// localhost unless it is listed here, which leaves client JS half-working on
// the phone (the /concept 3D scene never boots). Allow this machine's own
// IPv4 addresses, read at startup so it keeps working when the Wi-Fi IP changes.
// Only `next dev` reads this; production builds ignore it.
const lanHosts = Object.values(networkInterfaces())
  .flat()
  .filter((a) => a && a.family === "IPv4" && !a.internal)
  .map((a) => a!.address);

const nextConfig: NextConfig = {
  // Emits `.next/standalone` (a minimal server + only the node_modules
  // actually needed at runtime) so the Docker runner stage doesn't have to
  // ship the full node_modules tree.
  output: "standalone",
  allowedDevOrigins: lanHosts,
};

export default nextConfig;
