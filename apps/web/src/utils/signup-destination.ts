export function dashboardDestination(value: string | null, origin: string) {
  if (!value || !origin) return "/dashboard";
  try {
    const target = new URL(value, origin);
    if (
      target.origin === origin &&
      (target.pathname === "/dashboard" ||
        target.pathname.startsWith("/dashboard/") ||
        target.pathname === "/access")
    ) {
      return target.pathname + target.search;
    }
  } catch {
    // Use the dashboard when the return URL is malformed.
  }
  return "/dashboard";
}
