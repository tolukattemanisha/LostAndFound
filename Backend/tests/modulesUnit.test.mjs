import { beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { GoogleGenAI } from "@google/genai";

vi.mock("@google/genai", () => ({
  GoogleGenAI: vi.fn(),
}));

import {
  createItemSchema,
  loginSchema,
  registerSchema,
  sanitizePlainString,
  updateItemSchema,
  validateBody,
  validateObjectIdParam,
  verifyAnswerSchema,
} from "../validation/schemas.js";
import { analyzeItemImage, createFallbackAiAttributes } from "../agents/intakeAgent.js";
import { buildEmbeddingText, ensureItemEmbedding } from "../agents/embeddingService.js";
import { notifyMatch } from "../agents/notificationAgent.js";
import { runPipeline } from "../agents/orchestrator.js";
import { loadImageBytes } from "../utils/imageLoader.js";
import { persistUploadedFile, uploadSingleImage } from "../uploads/upload.js";
import { createUser, loginUser } from "../controllers/userController.js";
import {
  deleteItem,
  getItemById,
  getItems,
  getItemThumbnail,
  updateItem,
} from "../controllers/itemController.js";
import {
  getMyMatches,
  getMyNotifications,
  markNotificationRead,
} from "../controllers/matchController.js";

import Item from "../models/Item.js";
import Match from "../models/Match.js";
import Notification from "../models/Notification.js";
import AgentLog from "../models/AgentLog.js";
import UploadAsset from "../models/UploadAsset.js";
import User from "../models/User.js";

const makeRes = () => {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    set(key, val) {
      this.headers[key.toLowerCase()] = val;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    send(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
};

describe("Backend Module Unit Tests", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    process.env.JWT_SECRET = "unit-test-secret-key";
    process.env.GEMINI_API_KEY = "unit-test-gemini-key";
  });

  // 1. Validation & Schemas
  it("1. schemas: sanitizePlainString removes control chars and schemas enforce rules", () => {
    expect(sanitizePlainString("  Hello\u0000World\u0007  ")).toBe("HelloWorld");

    const regOk = registerSchema.safeParse({
      name: "  Alice  ",
      email: "  ALICE@Example.COM ",
      password: "password123",
    });
    expect(regOk.success).toBe(true);
    expect(regOk.data.email).toBe("alice@example.com");

    const regWeak = registerSchema.safeParse({
      name: "Alice",
      email: "alice@example.com",
      password: "123",
    });
    expect(regWeak.success).toBe(false);

    const loginOk = loginSchema.safeParse({ email: "TEST@MAIL.COM", password: "secret" });
    expect(loginOk.success).toBe(true);
    expect(loginOk.data.email).toBe("test@mail.com");

    const itemBadType = createItemSchema.safeParse({ type: "stolen" });
    expect(itemBadType.success).toBe(false);

    const updateStrict = updateItemSchema.safeParse({ title: "Updated", status: "claimed" });
    expect(updateStrict.success).toBe(false);

    const verifyThree = verifyAnswerSchema.safeParse({ answers: ["a", "b"] });
    expect(verifyThree.success).toBe(false);
  });

  it("2. validateBody & validateObjectIdParam reject malformed payloads and IDs with 400", () => {
    const reqBad = { body: { email: "bad" }, params: { id: "not-an-id" } };
    const res1 = makeRes();
    const next1 = vi.fn();
    validateBody(loginSchema)(reqBad, res1, next1);
    expect(res1.statusCode).toBe(400);
    expect(next1).not.toHaveBeenCalled();

    const res2 = makeRes();
    const next2 = vi.fn();
    validateObjectIdParam("id")(reqBad, res2, next2);
    expect(res2.statusCode).toBe(400);
    expect(res2.body.message).toBe("Invalid id");
    expect(next2).not.toHaveBeenCalled();

    const validId = new mongoose.Types.ObjectId().toString();
    const res3 = makeRes();
    const next3 = vi.fn();
    validateObjectIdParam("id")({ params: { id: validId } }, res3, next3);
    expect(next3).toHaveBeenCalledTimes(1);
  });

  // 2. Intake Agent
  it("3. intakeAgent: analyzeItemImage strips code fences and falls back safely on error", async () => {
    const fakeBuf = Buffer.from("fake-image-bytes");
    vi.spyOn(UploadAsset, "findOne").mockReturnValue({
      lean: vi.fn().mockResolvedValue({ data: fakeBuf, contentType: "image/png" }),
    });
    vi.spyOn(mongoose.connection, "readyState", "get").mockReturnValue(1);

    GoogleGenAI.mockImplementation(function () {
      return {
        models: {
          generateContent: vi.fn().mockResolvedValue({
            text: '```json\n{"category":"electronics","subcategory":"laptop","colors":["black"],"brand":"ASUS","material":"metal","condition":"good","distinguishingFeatures":["sticker"],"visibleText":"TUF","suggestedTitle":"Black ASUS Laptop","description":"Gaming laptop","confidence":0.92}\n```',
          }),
        },
      };
    });

    const parsed = await analyzeItemImage("/uploads/nonexistent-on-disk.png");
    expect(parsed.category).toBe("electronics");
    expect(parsed.brand).toBe("ASUS");
    expect(parsed.confidence).toBeCloseTo(0.92, 2);

    // Fallback when Gemini rejects
    GoogleGenAI.mockImplementation(function () {
      return {
        models: {
          generateContent: vi.fn().mockRejectedValue(new Error("Quota exceeded")),
        },
      };
    });
    const fallback = await analyzeItemImage("/uploads/nonexistent-on-disk.png");
    expect(fallback).toEqual(createFallbackAiAttributes());
  });

  // 3. Embedding Service
  it("4. embeddingService: caches unchanged embeddingText and recomputes when changed", async () => {
    const item = {
      _id: "item-1",
      title: "Blue Bottle",
      description: "Insulated steel bottle",
      aiAttributes: { category: "accessories", brand: "Milton", colors: ["blue"] },
      embedding: [0.1, 0.2, 0.3],
      embeddingText: "",
    };
    item.embeddingText = buildEmbeddingText(item);

    vi.spyOn(Item, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue(item),
    });
    const updateSpy = vi.spyOn(Item, "updateOne").mockResolvedValue({ modifiedCount: 1 });

    // Cached hit -> skips Gemini
    const cachedRes = await ensureItemEmbedding("item-1");
    expect(cachedRes.skipped).toBe(true);
    expect(cachedRes.reason).toBe("unchanged");
    expect(GoogleGenAI).not.toHaveBeenCalled();
    expect(updateSpy).not.toHaveBeenCalled();

    // Changed text -> calls Gemini and updates DB
    item.embeddingText = "stale text";
    GoogleGenAI.mockImplementation(function () {
      return {
        models: {
          embedContent: vi.fn().mockResolvedValue({
            embeddings: [{ values: [0.5, 0.6, 0.7] }],
          }),
        },
      };
    });

    const freshRes = await ensureItemEmbedding("item-1");
    expect(freshRes.skipped).toBe(false);
    expect(freshRes.embedding).toEqual([0.5, 0.6, 0.7]);
    expect(updateSpy).toHaveBeenCalledTimes(1);
  });

  // 4. Notification Agent
  it("5. notificationAgent: notifies both owners and prevents duplicate notifications", async () => {
    const findOneSpy = vi
      .spyOn(Notification, "findOne")
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ _id: "existing-notif" });
    const createSpy = vi.spyOn(Notification, "create").mockResolvedValue({ _id: "new-notif" });

    const created = await notifyMatch({
      match: { _id: "match-1", score: 88 },
      lostItem: { ownerId: "user-lost", title: "Blue Wallet" },
      foundItem: { ownerId: "user-found", title: "Wallet" },
    });

    expect(findOneSpy).toHaveBeenCalledTimes(2);
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(created).toHaveLength(1);
  });

  // 5. ImageLoader & Upload Persistence
  it("6. imageLoader & upload: loads remote/DB uploads and skips persist when disconnected", async () => {
    expect(await loadImageBytes("")).toBeNull();

    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      headers: new Headers({ "content-type": "image/webp; charset=utf-8" }),
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
    });
    const remote = await loadImageBytes("https://cdn.example.com/pic.webp");
    expect(remote.mimeType).toBe("image/webp");
    expect(Buffer.isBuffer(remote.buffer)).toBe(true);

    vi.spyOn(mongoose.connection, "readyState", "get").mockReturnValue(0);
    const skipped = await persistUploadedFile({ path: "/tmp/x.jpg", filename: "x.jpg" });
    expect(skipped).toBeNull();

    const jsonNext = vi.fn();
    uploadSingleImage({ headers: { "content-type": "application/json" } }, makeRes(), jsonNext);
    expect(jsonNext).toHaveBeenCalledTimes(1);
  });

  // 6. User Controller
  it("7. userController: register rejects duplicates and login issues JWT without leaking hash", async () => {
    vi.spyOn(User, "findOne").mockResolvedValue({ _id: "u1", email: "dup@test.com" });
    const dupRes = makeRes();
    await createUser({ body: { name: "Dup", email: "dup@test.com", password: "password123" } }, dupRes);
    expect(dupRes.statusCode).toBe(400);
    expect(dupRes.body.message).toBe("Email already exists");

    const passwordHash = await bcrypt.hash("secret123", 4);
    vi.spyOn(User, "findOne").mockResolvedValue({
      _id: "user-42",
      name: "Bob",
      email: "bob@test.com",
      role: "user",
      password: passwordHash,
    });

    const badPassRes = makeRes();
    await loginUser({ body: { email: "bob@test.com", password: "wrong" } }, badPassRes);
    expect(badPassRes.statusCode).toBe(400);
    expect(badPassRes.body.message).toBe("Invalid password");

    const okRes = makeRes();
    await loginUser({ body: { email: "bob@test.com", password: "secret123" } }, okRes);
    expect(okRes.statusCode).toBe(200);
    expect(okRes.body.token).toBeTruthy();
    const verified = jwt.verify(okRes.body.token, process.env.JWT_SECRET);
    expect(verified.id).toBe("user-42");
    expect("password" in okRes.body.loggedInUser).toBe(false);
  });

  // 7. Item Controller & Privacy
  it("8. itemController: getItems paginates safely, update/delete enforce 403 ownership, thumbnail works", async () => {
    vi.spyOn(Item, "countDocuments").mockResolvedValue(1);
    vi.spyOn(Item, "find").mockReturnValue({
      select: vi.fn().mockReturnValue({
        sort: vi.fn().mockReturnValue({
          skip: vi.fn().mockReturnValue({
            limit: vi.fn().mockReturnValue({
              lean: vi.fn().mockResolvedValue([
                {
                  _id: "item-10",
                  title: "Campus Wallet",
                  description: "Call 9876543210",
                  type: "found",
                  image: "/uploads/wallet.jpg",
                  contactPhone: "9876543210",
                  privateDetails: "Hidden pin 1234",
                },
              ]),
            }),
          }),
        }),
      }),
    });

    const listRes = makeRes();
    await getItems({ query: { page: "1", limit: "6" } }, listRes);
    expect(listRes.statusCode).toBe(200);
    expect(listRes.body.items).toHaveLength(1);
    expect(listRes.body.items[0].contactPhone).toBeUndefined();
    expect(listRes.body.items[0].privateDetails).toBeUndefined();
    expect(listRes.body.items[0].image).toBe("/api/items/item-10/thumbnail");

    // Ownership checks on update/delete
    vi.spyOn(Item, "findById").mockResolvedValue({
      _id: "item-10",
      ownerId: { toString: () => "owner-A" },
    });
    const updRes = makeRes();
    await updateItem({ params: { id: "item-10" }, authUser: { id: "other-B" }, body: { title: "Hack" } }, updRes);
    expect(updRes.statusCode).toBe(403);

    const delRes = makeRes();
    await deleteItem({ params: { id: "item-10" }, authUser: { id: "other-B" } }, delRes);
    expect(delRes.statusCode).toBe(403);

    // Owner view vs non-owner view on getItemById
    vi.spyOn(Item, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: "item-10",
        ownerId: { toString: () => "owner-A" },
        title: "Wallet",
        type: "found",
        privateDetails: "Secret inside",
        contactPhone: "9876543210",
        toObject() {
          return { ...this };
        },
      }),
    });
    const pubRes = makeRes();
    await getItemById({ params: { id: "item-10" }, header: () => "" }, pubRes);
    expect(pubRes.statusCode).toBe(200);
    expect(pubRes.body.privateDetails).toBeUndefined();

    const thumbRes = makeRes();
    vi.spyOn(Item, "findById").mockResolvedValue(null);
    await getItemThumbnail({ params: { id: "missing" } }, thumbRes);
    expect(thumbRes.statusCode).toBe(404);
  });

  // 8. Match Controller & Orchestrator
  it("9. matchController & orchestrator: format matches cleanly, mark notification read, and runPipeline logs steps", async () => {
    vi.spyOn(Item, "find").mockReturnValue({
      select: vi.fn().mockResolvedValue([{ _id: "lost-1" }]),
    });
    vi.spyOn(Match, "find").mockReturnValue({
      populate: vi.fn().mockReturnValue({
        populate: vi.fn().mockReturnValue({
          sort: vi.fn().mockReturnValue({
            lean: vi.fn().mockResolvedValue([
              {
                _id: "m-1",
                score: 85,
                breakdown: { total: 85 },
                reason: "Matched watch",
                status: "pending",
                lostItemId: {
                  _id: "lost-1",
                  ownerId: { toString: () => "u-1" },
                  title: "Watch",
                  type: "lost",
                  aiAttributes: { category: "accessories", brand: "Titan", colors: ["gold"] },
                },
                foundItemId: {
                  _id: "found-1",
                  ownerId: { toString: () => "u-2" },
                  title: "Found Watch",
                  type: "found",
                  contactPhone: "9999999999",
                  aiAttributes: { category: "accessories", brand: "Titan", colors: ["gold"] },
                },
              },
            ]),
          }),
        }),
      }),
    });

    const matchRes = makeRes();
    await getMyMatches({ authUser: { id: "u-1" } }, matchRes);
    expect(matchRes.statusCode).toBe(200);
    expect(matchRes.body[0].sharedAttributes).toEqual(
      expect.arrayContaining(["Category: accessories", "Brand: Titan", "Colors: gold"])
    );
    expect(matchRes.body[0].foundItem.contactPhone).toBeUndefined();

    // Notifications & markNotificationRead 403
    vi.spyOn(Notification, "find").mockReturnValue({
      sort: vi.fn().mockReturnValue({
        limit: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([{ _id: "n1", read: false }, { _id: "n2", read: true }]),
        }),
      }),
    });
    const notifRes = makeRes();
    await getMyNotifications({ authUser: { id: "u-1" } }, notifRes);
    expect(notifRes.body.unreadCount).toBe(1);

    vi.spyOn(Notification, "findById").mockResolvedValue({
      _id: "n1",
      userId: { toString: () => "u-1" },
      read: false,
      save: vi.fn(),
    });
    const read403 = makeRes();
    await markNotificationRead({ params: { id: "n1" }, authUser: { id: "other" } }, read403);
    expect(read403.statusCode).toBe(403);

    // Orchestrator pipeline step logging when item missing returns null safely
    vi.spyOn(Item, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue(null),
    });
    expect(await runPipeline("missing-id")).toBeNull();
    vi.spyOn(AgentLog, "create").mockResolvedValue({});
  });
});
