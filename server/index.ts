import "dotenv/config";
import "./env";
import { createApp, log } from "./app";
import { serveStatic } from "./static";
import { startCronJobs } from "./cron";

export { log };

async function startServer() {
  const { app, httpServer } = await createApp();

  // One-time demo/bootstrap tasks and in-process cron are for a traditional
  // long-running server only. Vercel uses scheduled function invocations.
  if (!process.env.VERCEL) {
    const { seedDatabase } = await import("./seed");
    await seedDatabase().catch(err => {
      console.error("Delayed database seeding failed:", err);
    });

    const { seedMockData } = await import("./seed-mock");
    seedMockData().catch(err => {
      console.error("Mock data seeding failed:", err);
    });

    const { storage } = await import("./storage");
    storage.getClubs()
      .then(allClubs => Promise.all(allClubs.map(c => storage.reconcileMemberCount(c.id))))
      .then(results => console.log(`[startup] Reconciled memberCount for ${results.length} clubs`))
      .catch(err => console.error("[startup] memberCount reconciliation failed:", err));

    storage.seedCitiesIfEmpty()
      .then(() => console.log("[startup] Cities seeded (or already present)"))
      .catch(err => console.error("[startup] City seeding failed:", err));

    startCronJobs();
  }

  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    { port, host: "0.0.0.0" },
    () => log(`serving on http://0.0.0.0:${port}`),
  );
}

startServer().catch(err => {
  console.error("Failed to start TribeUp server:", err);
  process.exit(1);
});
