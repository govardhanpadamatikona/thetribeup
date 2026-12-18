import type { Express } from "express";
import { createServer, type Server } from "http";
import { registerAuthRoutes } from "./auth";
import { registerAllRoutes } from "./routes/index";
import { runEventReminderJob } from "./cron";
import { timingSafeEqual } from "crypto";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  app.get("/api/health", (_req, res) => res.json({ ok: true }));

  // Vercel Cron calls this endpoint using Authorization: Bearer <CRON_SECRET>.
  app.get("/api/cron/event-reminders", async (req, res) => {
    const secret = process.env.CRON_SECRET;
    const supplied = req.headers.authorization ?? "";
    const expected = secret ? `Bearer ${secret}` : "";
    const suppliedBuffer = Buffer.from(supplied);
    const expectedBuffer = Buffer.from(expected);

    if (!secret || suppliedBuffer.length !== expectedBuffer.length ||
        !timingSafeEqual(suppliedBuffer, expectedBuffer)) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    try {
      const sent = await runEventReminderJob();
      return res.json({ ok: true, sent });
    } catch (error) {
      console.error("[cron] Event reminder invocation failed:", error);
      return res.status(500).json({ message: "Reminder job failed" });
    }
  });
  registerAuthRoutes(app);
  return registerAllRoutes(app, httpServer);
}
