import type { Express } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import rateLimit from "express-rate-limit";
import { isAuthenticated } from "../auth";
import { v2 as cloudinary } from "cloudinary";
import { Readable } from "stream";

const USE_CLOUDINARY = !!(
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_SECRET
);

if (USE_CLOUDINARY) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  console.log("[upload] Cloudinary configured — uploads will go to Cloudinary");
} else {
  console.log("[upload] Cloudinary not configured — falling back to local disk uploads");
}

const uploadDir = path.resolve(process.cwd(), "uploads");
if (!USE_CLOUDINARY && !process.env.VERCEL) {
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
}

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);

const diskStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    const rawExt = path.extname(file.originalname).toLowerCase();
    const ext = ALLOWED_EXTENSIONS.has(rawExt) ? rawExt : ".webp";
    cb(null, `${unique}${ext}`);
  },
});

const upload = multer({
  storage: (USE_CLOUDINARY || process.env.VERCEL) ? multer.memoryStorage() : diskStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED_MIME_TYPES.has(file.mimetype) && ALLOWED_EXTENSIONS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error("Only image files (jpg, png, webp, gif) are allowed"));
    }
  },
});

async function uploadToCloudinary(buffer: Buffer, mimetype: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const resourceType = mimetype.startsWith("image/") ? "image" : "raw";
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: "tribeup",
        resource_type: resourceType,
        transformation: [{ quality: "auto", fetch_format: "auto" }],
      },
      (error, result) => {
        if (error || !result) return reject(error ?? new Error("Cloudinary upload failed"));
        resolve(result.secure_url);
      }
    );
    Readable.from(buffer).pipe(uploadStream);
  });
}

const uploadRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { keyGeneratorIpFallback: false },
  keyGenerator: (req: any) => req.user?.claims?.sub ?? req.ip ?? "unknown",
  handler: (_req, res) => {
    res.status(429).json({ message: "Too many uploads. Please try again later." });
  },
});

export function registerUploadRoutes(app: Express): void {
  app.post("/api/upload", isAuthenticated, uploadRateLimiter, (req, res, next) => {
    if (process.env.VERCEL && !USE_CLOUDINARY) {
      return res.status(503).json({ message: "Image uploads are not configured. Please configure Cloudinary." });
    }
    return upload.single("file")(req, res, next);
  }, async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" });
    }

    try {
      let publicUrl: string;

      if (USE_CLOUDINARY && req.file.buffer) {
        publicUrl = await uploadToCloudinary(req.file.buffer, req.file.mimetype);
      } else {
        const domain = process.env.REPLIT_DEV_DOMAIN || process.env.REPLIT_DOMAINS?.split(",")[0];
        const baseUrl = domain ? `https://${domain}` : `${req.protocol}://${req.get("host")}`;
        publicUrl = `${baseUrl}/uploads/${req.file.filename}`;
      }

      return res.json({ url: publicUrl });
    } catch (err) {
      console.error("[upload] Upload failed:", err);
      return res.status(500).json({ message: "Upload failed. Please try again." });
    }
  });
}
