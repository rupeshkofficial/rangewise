import type { MetadataRoute } from "next";

const SITE = "https://rangewise-ebon.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE, changeFrequency: "daily", priority: 1 },
    { url: `${SITE}/board`, changeFrequency: "hourly", priority: 0.9 },
    { url: `${SITE}/positions`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE}/methodology`, changeFrequency: "monthly", priority: 0.6 },
  ];
}
