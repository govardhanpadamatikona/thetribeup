import "dotenv/config";
import "./env";
import express, { type Request, Response, NextFunction } from "express";
import fs from "fs";
import path from "path";
import helmet from "helmet";
import cors from "cors";
import compression from "compression";
import cookieParser from "cookie-parser";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { setupAuth } from "./auth";
import { startCronJobs } from "./cron";

const app = express();

const httpServer = createServer(app);

app.use(compression());

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "checkout.razorpay.com", "cdn.razorpay.com"],
        styleSrc: ["'self'", "'unsafe-inline'", "fonts.googleapis.com"],
        fontSrc: ["'self'", "fonts.gstatic.com"],
        imgSrc: ["'self'", "data:", "blob:", "res.cloudinary.com", "*.cloudinary.com", "*.supabase.co", "lh3.googleusercontent.com"],
        connectSrc: ["'self'", "*.razorpay.com", "api.razorpay.com", "*.supabase.co", "*.cloudinary.com", "api.cloudinary.com"],
        frameSrc: ["'self'", "api.razorpay.com", "checkout.razorpay.com"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
    },
  }),
);

const allowedOrigins = process.env.NODE_ENV === "production"
  ? (process.env.ALLOWED_ORIGINS ?? "").split(",").map(s => s.trim()).filter(Boolean)
  : true;

app.use(
  cors({
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
    maxAge: 86400,
  }),
);



declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

const uploadsDir = path.resolve(process.cwd(), "uploads");
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
app.use("/uploads", express.static(uploadsDir));

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      log(`${req.method} ${path} ${res.statusCode} in ${duration}ms`);
    }
  });

  next();
});

(async () => {
  setupAuth(app);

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

  await registerRoutes(httpServer, app);
  startCronJobs();

  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    console.error("Internal Server Error:", err);

    if (res.headersSent) {
      return next(err);
    }

    return res.status(status).json({ message });
  });

  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: "0.0.0.0"

    },
    () => {
      log(`serving on http://0.0.0.0:${port}`);
    },
  );
})();
