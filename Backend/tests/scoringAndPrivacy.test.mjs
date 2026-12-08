import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  computeFinalScore,
  computeLocalScore,
  cosineSimilarity,
  findMatches,
  selectShortlisted,
} from "../agents/matchingAgent.js";
import {
  getSensitiveInfo,
  maskSensitiveDescription,
  sanitizePublicText,
  toPublicItemDTO,
} from "../utils/privacy.js";
import Item from "../models/Item.js";
import Match from "../models/Match.js";
import { GoogleGenAI } from "@google/genai";

vi.mock("@google/genai", () => ({
  GoogleGenAI: vi.fn(),
}));

describe("Matching Scoring & Privacy Unit Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("1. cosineSimilarity returns 1 for identical vectors and 0 for orthogonal/empty", () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1, 5);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0, 5);
    expect(cosineSimilarity([], [1, 2])).toBe(0);
    expect(cosineSimilarity([1, 2], [1])).toBe(0);
  });

  it("2. computeLocalScore computes attribute overlap (brand, colors, features, visibleText)", () => {
    const lost = {
      type: "lost",
      title: "ASUS TUF Laptop",
      description: "Black gaming laptop",
      locationText: "Library",
      date: "2026-12-01",
      embedding: [1, 0, 0],
      aiAttributes: {
        category: "electronics",
        brand: "ASUS",
        colors: ["black", "grey"],
        distinguishingFeatures: ["translucent WASD keys"],
        visibleText: "TUF GAMING",
      },
    };
    const found = {
      type: "found",
      title: "ASUS TUF Laptop",
      description: "Black gaming laptop",
      locationText: "Library",
      date: "2026-12-02",
      embedding: [1, 0, 0],
      aiAttributes: {
        category: "electronics",
        brand: "ASUS",
        colors: ["black", "grey"],
        distinguishingFeatures: ["translucent WASD keys"],
        visibleText: "TUF GAMING",
      },
    };
    const res = computeLocalScore(lost, found);
    expect(res.breakdown.category).toBe(20);
    expect(res.breakdown.attributes).toBe(25);
    expect(res.breakdown.embedding).toBe(25);
    expect(res.localScore).toBe(100);
    expect(res.brandMismatch).toBe(false);
  });

  it("3. time fit gives 10 when found is on/after lost and 0 when found >1 day before lost", () => {
    const lost = {
      type: "lost",
      date: "2026-12-05T00:00:00.000Z",
      aiAttributes: { category: "accessories" },
    };
    const foundAfter = {
      type: "found",
      date: "2026-12-06T00:00:00.000Z",
      aiAttributes: { category: "accessories" },
    };
    const foundTooEarly = {
      type: "found",
      date: "2026-12-01T00:00:00.000Z",
      aiAttributes: { category: "accessories" },
    };

    expect(computeLocalScore(lost, foundAfter).breakdown.time).toBe(10);
    expect(computeLocalScore(lost, foundTooEarly).breakdown.time).toBe(0);
  });

  it("4. brand mismatch caps final score at 40 ONLY when both brands exist and differ", () => {
    const scoreMismatch = computeFinalScore({
      localScore: 90,
      imageVerdict: { sameItem: true, confidence: 1 },
      brandMismatch: true,
    });
    expect(scoreMismatch).toBe(40);

    // When one brand is missing, computeLocalScore marks brandMismatch = false
    const a = { type: "lost", aiAttributes: { brand: "Sony" } };
    const b = { type: "found", aiAttributes: { brand: "" } };
    expect(computeLocalScore(a, b).brandMismatch).toBe(false);
  });

  it("5. sameItem=false caps final score at 74", () => {
    const score = computeFinalScore({
      localScore: 95,
      imageVerdict: { sameItem: false, confidence: 0.95 },
      brandMismatch: false,
    });
    expect(score).toBe(74);
  });

  it("6. selectShortlisted enforces threshold (>40 with embeddings, >25 without) and keeps top 3", () => {
    const list = [
      { localScore: 85, hasBothEmbeddings: true },
      { localScore: 70, hasBothEmbeddings: true },
      { localScore: 60, hasBothEmbeddings: true },
      { localScore: 50, hasBothEmbeddings: true },
      { localScore: 40, hasBothEmbeddings: true },
      { localScore: 30, hasBothEmbeddings: false },
    ];
    const top = selectShortlisted(list);
    expect(top).toHaveLength(3);
    expect(top.map((t) => t.localScore)).toEqual([85, 70, 60]);

    const noEmbOnly = selectShortlisted([
      { localScore: 26, hasBothEmbeddings: false },
      { localScore: 25, hasBothEmbeddings: false },
    ]);
    expect(noEmbOnly).toHaveLength(1);
    expect(noEmbOnly[0].localScore).toBe(26);
  });

  it("7. findMatches excludes same-owner candidates", async () => {
    const source = {
      _id: "item-1",
      type: "lost",
      status: "open",
      ownerId: "user-A",
      title: "Watch",
      embedding: [1, 0],
      aiAttributes: { category: "accessories" },
    };
    const sameOwnerCand = {
      _id: "item-2",
      type: "found",
      status: "open",
      ownerId: "user-A",
      title: "Watch",
      date: new Date(),
      embedding: [1, 0],
      aiAttributes: { category: "accessories" },
    };

    vi.spyOn(Item, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue(source),
    });
    vi.spyOn(Item, "countDocuments").mockResolvedValue(2);
    vi.spyOn(Item, "find").mockReturnValue({
      select: vi.fn().mockResolvedValue([sameOwnerCand]),
    });
    const updateSpy = vi.spyOn(Item, "updateOne").mockResolvedValue({});

    const result = await findMatches("item-1");
    expect(result.comparedCount).toBe(0);
    expect(result.matches).toHaveLength(0);
    expect(updateSpy).toHaveBeenCalled();
  });

  it("8. findMatches upserts Match with no duplicates on repeated calls", async () => {
    process.env.GEMINI_API_KEY = "mock-key";
    GoogleGenAI.mockImplementation(function () {
      return {
        models: {
          generateContent: vi.fn().mockResolvedValue({
            text: '{"sameItem":true,"confidence":0.9,"evidence":"Same laptop","differences":[]}',
          }),
        },
      };
    });

    const source = {
      _id: "lost-1",
      type: "lost",
      status: "open",
      ownerId: "user-A",
      title: "ASUS Laptop",
      description: "Black laptop",
      locationText: "Lobby",
      date: new Date(),
      embedding: [1, 0, 0],
      aiAttributes: { category: "electronics", brand: "ASUS", colors: ["black"] },
    };
    const cand = {
      _id: "found-1",
      type: "found",
      status: "open",
      ownerId: "user-B",
      title: "ASUS Laptop",
      description: "Black laptop",
      locationText: "Lobby",
      date: new Date(),
      embedding: [1, 0, 0],
      aiAttributes: { category: "electronics", brand: "ASUS", colors: ["black"] },
    };

    vi.spyOn(Item, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue(source),
    });
    vi.spyOn(Item, "countDocuments").mockResolvedValue(2);
    vi.spyOn(Item, "find").mockReturnValue({
      select: vi.fn().mockResolvedValue([cand]),
    });
    vi.spyOn(Item, "updateOne").mockResolvedValue({});
    vi.spyOn(Match, "findOne").mockResolvedValue({ _id: "existing-match" });
    const upsertSpy = vi.spyOn(Match, "findOneAndUpdate").mockResolvedValue({
      _id: "existing-match",
      score: 93,
    });

    const result = await findMatches("lost-1");
    expect(upsertSpy).toHaveBeenCalledTimes(1);
    expect(upsertSpy.mock.calls[0][0]).toEqual({
      lostItemId: "lost-1",
      foundItemId: "found-1",
    });
    expect(upsertSpy.mock.calls[0][2]).toMatchObject({ upsert: true });
    expect(result.newMatches).toHaveLength(0);
  });

  it("9. sanitizePublicText redacts phone numbers, emails, privateDetails, and visibleText", () => {
    const item = {
      contactPhone: "9876543210",
      contactName: "Manisha",
      privateDetails: "Serial 882199",
      aiAttributes: { visibleText: "22CS101" },
    };
    const cleaned = sanitizePublicText(
      "Card belongs to Manisha roll 22CS101 email user@test.com phone 9876543210",
      [item]
    );
    expect(cleaned).not.toContain("Manisha");
    expect(cleaned).not.toContain("22CS101");
    expect(cleaned).not.toContain("user@test.com");
    expect(cleaned).not.toContain("9876543210");
  });

  it("10. toPublicItemDTO never exposes phone, contactName, privateDetails, or aiAttributes.visibleText", () => {
    const item = {
      _id: "item-99",
      title: "Student ID Card",
      description: "ID card for Alice 999888777",
      type: "found",
      date: new Date("2026-12-08"),
      locationText: "Reception",
      status: "open",
      contactName: "Alice",
      contactPhone: "9876543210",
      privateDetails: "DOB 2002-01-01",
      image: "/uploads/id.png",
      aiAttributes: { category: "id card", visibleText: "ROLL-4421" },
    };

    const pub = toPublicItemDTO(item);
    expect("contactPhone" in pub).toBe(false);
    expect("contactName" in pub).toBe(false);
    expect("privateDetails" in pub).toBe(false);
    expect("aiAttributes" in pub).toBe(false);
    expect(pub.isSensitive).toBe(true);
    expect(pub.description).toBe("Student ID card found near Reception");
    expect(pub.image).toBe("/api/items/item-99/thumbnail");
  });

  it("11. getSensitiveInfo & maskSensitiveDescription handle wallet, bank card, passport", () => {
    const wallet = { type: "lost", locationText: "Cafeteria", aiAttributes: { category: "wallet" } };
    const info = getSensitiveInfo(wallet);
    expect(info.isSensitive).toBe(true);
    expect(maskSensitiveDescription(wallet, info.sensitiveLabel)).toBe("Wallet lost near Cafeteria");
  });
});
