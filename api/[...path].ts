import type { Request, Response } from "express";
import { createApp } from "../server/app";

let appPromise: ReturnType<typeof createApp> | undefined;

/**
 * Vercel catch-all API function.
 * The cached promise initializes Express once per warm function instance.
 */
export default async function handler(req: Request, res: Response) {
  try {
    appPromise ??= createApp();
    const { app } = await appPromise;
    return app(req, res);
  } catch (error) {
    appPromise = undefined;
    console.error("[vercel] Failed to initialize TribeUp API:", error);
    return res.status(500).json({ message: "API initialization failed" });
  }
}
