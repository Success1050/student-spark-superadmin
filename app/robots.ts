import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/guide", "/schools", "/auth/"],
        disallow: ["/superadmin/", "/app/", "/teacher/", "/school-admin/", "/school-finance/", "/parent/"],
      },
    ],
  };
}
