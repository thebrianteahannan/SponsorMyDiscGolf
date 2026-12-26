export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { warmAdminPlayerSearch } = await import("./lib/adminPlayerSearch");
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      warmAdminPlayerSearch();
      const { startFeaturedSchedule } = await import("./lib/weeklyFeatured");
      startFeaturedSchedule();
    }
  }
}
