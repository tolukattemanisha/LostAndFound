import mongoose from "mongoose";
import { z } from "zod";

export const sanitizePlainString = (val) =>
  String(val ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();

const cleanString = (maxLen = 500) =>
  z.preprocess(
    (val) => (val === undefined || val === null ? "" : sanitizePlainString(val)),
    z.string().max(maxLen)
  );

const optionalCleanString = (maxLen = 500) =>
  z.preprocess(
    (val) => (val === undefined || val === null ? undefined : sanitizePlainString(val)),
    z.string().max(maxLen).optional()
  );

export const registerSchema = z.object({
  name: z.preprocess(
    (v) => sanitizePlainString(v),
    z.string().min(1, "Name is required").max(100)
  ),
  email: z.preprocess(
    (v) => sanitizePlainString(v).toLowerCase(),
    z.string().email("Valid email is required").max(254)
  ),
  password: z
    .string({ required_error: "Password is required" })
    .min(6, "Password too weak")
    .max(128),
});

export const loginSchema = z.object({
  email: z.preprocess(
    (v) => sanitizePlainString(v).toLowerCase(),
    z.string().min(1, "Email and password are required").max(254)
  ),
  password: z.string({ required_error: "Email and password are required" }).min(1, "Email and password are required").max(128),
});

export const createItemSchema = z.object({
  type: z.enum(["lost", "found"], {
    errorMap: () => ({ message: "Type must be lost or found" }),
  }),
  title: optionalCleanString(150),
  description: optionalCleanString(2000),
  locationText: optionalCleanString(200),
  location: optionalCleanString(200),
  reportedAt: optionalCleanString(200),
  eventTime: optionalCleanString(100),
  collectFrom: optionalCleanString(200),
  privateDetails: optionalCleanString(1000),
  contactName: optionalCleanString(100),
  contactPhone: optionalCleanString(30),
  date: z.preprocess(
    (v) => (v === undefined || v === null || v === "" ? undefined : String(v)),
    z.string().max(50).optional()
  ),
  image: optionalCleanString(1000),
  aiAttributes: z.any().optional(),
});

export const updateItemSchema = z
  .object({
    title: z.preprocess((v) => (v === undefined ? undefined : sanitizePlainString(v)), z.string().min(1).max(150).optional()),
    description: optionalCleanString(2000),
    locationText: optionalCleanString(200),
    reportedAt: optionalCleanString(200),
    eventTime: optionalCleanString(100),
    collectFrom: optionalCleanString(200),
    type: z.enum(["lost", "found"]).optional(),
    contactName: optionalCleanString(100),
    contactPhone: optionalCleanString(30),
    privateDetails: optionalCleanString(1000),
  })
  .strict();

export const verifyAnswerSchema = z.object({
  answers: z
    .array(
      z.union([
        cleanString(500),
        z.object({
          id: optionalCleanString(20),
          answer: cleanString(500),
        }),
      ])
    )
    .length(3, "Please provide answers for all 3 verification questions"),
});

export const validateBody = (schema) => (req, res, next) => {
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    const firstIssue = parsed.error.issues?.[0]?.message || "Invalid request payload";
    return res.status(400).json({ message: firstIssue });
  }
  req.body = parsed.data;
  next();
};

export const validateObjectIdParam = (paramName = "id") => (req, res, next) => {
  const idVal = req.params?.[paramName];
  if (!idVal || !mongoose.Types.ObjectId.isValid(idVal)) {
    return res.status(400).json({ message: `Invalid ${paramName}` });
  }
  next();
};
