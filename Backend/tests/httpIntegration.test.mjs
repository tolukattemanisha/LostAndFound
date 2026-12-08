import http from "node:http";
import { Duplex } from "node:stream";
import { beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";

process.env.VITEST = "1";
process.env.MOCK_DB = "1";
process.env.JWT_SECRET = "integration-test-jwt-secret";
process.env.FRONTEND_ORIGIN = "http://localhost:5173";

import { app } from "../server.js";
import User from "../models/User.js";
import Item from "../models/Item.js";
import Match from "../models/Match.js";
import AgentLog from "../models/AgentLog.js";
import UploadAsset from "../models/UploadAsset.js";

/**
 * Dispatches an HTTP request directly through the Express `app` pipeline
 * using Node's native IncomingMessage and ServerResponse without opening a TCP socket.
 */
const requestApp = async (targetPath, options = {}) => {
  const method = (options.method || "GET").toUpperCase();
  const headers = Object.fromEntries(
    Object.entries(options.headers || {}).map(([k, v]) => [k.toLowerCase(), String(v)])
  );
  const rawBody = options.body !== undefined ? Buffer.from(options.body) : null;
  if (rawBody && !headers["content-length"]) {
    headers["content-length"] = String(rawBody.length);
  }

  const socket = new Duplex({
    read() {},
    write(chunk, encoding, cb) {
      cb();
    },
  });
  socket.remoteAddress = "127.0.0.1";
  socket.encrypted = false;

  const req = new http.IncomingMessage(socket);
  req.method = method;
  req.url = targetPath;
  req.headers = headers;

  const res = new http.ServerResponse(req);
  const chunks = [];
  const origWrite = res.write.bind(res);
  const origEnd = res.end.bind(res);

  res.write = (chunk, encoding, cb) => {
    if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
    return origWrite(chunk, encoding, cb);
  };

  const done = new Promise((resolve) => {
    res.end = (chunk, encoding, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      const result = origEnd(chunk, encoding, cb);
      const bodyBuffer = Buffer.concat(chunks);
      const outHeaders = new Headers();
      for (const [key, val] of Object.entries(res.getHeaders())) {
        if (val !== undefined) {
          outHeaders.set(key, Array.isArray(val) ? val.join(", ") : String(val));
        }
      }
      resolve({
        status: res.statusCode,
        headers: outHeaders,
        text: async () => bodyBuffer.toString("utf8"),
        json: async () => JSON.parse(bodyBuffer.toString("utf8")),
        arrayBuffer: async () =>
          bodyBuffer.buffer.slice(bodyBuffer.byteOffset, bodyBuffer.byteOffset + bodyBuffer.byteLength),
      });
      return result;
    };
  });

  app(req, res);

  if (rawBody) {
    req.push(rawBody);
  }
  req.push(null);

  return done;
};

describe("Backend Express HTTP Integration Tests", () => {
  let usersStore;
  let itemsStore;
  let matchesStore;
  let assetsStore;

  beforeEach(() => {
    vi.restoreAllMocks();
    usersStore = new Map();
    itemsStore = new Map();
    matchesStore = new Map();
    assetsStore = new Map();

    // Mock User lookups + save
    vi.spyOn(User, "findOne").mockImplementation(async (query) => {
      if (query?.email) {
        for (const u of usersStore.values()) {
          if (u.email === query.email) return u;
        }
      }
      return null;
    });
    vi.spyOn(User.prototype, "save").mockImplementation(async function () {
      if (!this._id) this._id = new mongoose.Types.ObjectId();
      usersStore.set(this._id.toString(), this);
      return this;
    });

    // Mock Item queries + save
    vi.spyOn(Item, "countDocuments").mockImplementation(async () => itemsStore.size);
    vi.spyOn(Item, "find").mockImplementation(() => {
      const list = Array.from(itemsStore.values()).map((doc) =>
        typeof doc.toObject === "function" ? doc.toObject() : doc
      );
      const chain = {
        select: () => chain,
        sort: () => chain,
        skip: () => chain,
        limit: () => chain,
        lean: async () => list,
      };
      return chain;
    });
    vi.spyOn(Item, "findById").mockImplementation((id) => {
      const found = itemsStore.get(String(id)) || null;
      const promiseLike = Promise.resolve(found);
      promiseLike.select = async () => found;
      return promiseLike;
    });
    vi.spyOn(Item, "findByIdAndUpdate").mockImplementation(async (id, updates) => {
      const item = itemsStore.get(String(id));
      if (!item) return null;
      Object.assign(item, updates);
      return item;
    });
    vi.spyOn(Item, "updateMany").mockImplementation(async (filter, update) => {
      const ids = filter?._id?.$in || [];
      for (const id of ids) {
        const item = itemsStore.get(String(id));
        if (item && update?.$set) Object.assign(item, update.$set);
      }
      return { modifiedCount: ids.length };
    });
    vi.spyOn(Item.prototype, "save").mockImplementation(async function () {
      if (!this._id) this._id = new mongoose.Types.ObjectId();
      const plain = this.toObject();
      const stored = {
        ...plain,
        _id: this._id,
        toObject: () => ({ ...plain, _id: this._id }),
        deleteOne: async () => {
          itemsStore.delete(this._id.toString());
        },
      };
      itemsStore.set(this._id.toString(), stored);
      return stored;
    });

    // Mock UploadAsset lookup
    vi.spyOn(UploadAsset, "findOne").mockImplementation(({ filename }) => ({
      lean: async () => assetsStore.get(filename) || null,
    }));

    // Mock Match lookup with populate chaining + AgentLog
    vi.spyOn(Match, "findById").mockImplementation((id) => {
      const m = matchesStore.get(String(id)) || null;
      const populated = m
        ? {
            ...m,
            lostItemId: itemsStore.get(String(m.lostItemId)) || m.lostItemId,
            foundItemId: itemsStore.get(String(m.foundItemId)) || m.foundItemId,
          }
        : null;
      const chain = {
        populate: () => chain,
        then: (resolve, reject) => Promise.resolve(populated).then(resolve, reject),
      };
      return chain;
    });
    vi.spyOn(AgentLog, "create").mockResolvedValue({});
  });

  it("1. Health check, Helmet headers, CORS policy, and 404 route work over HTTP", async () => {
    const health = await requestApp("/", {
      headers: { Origin: "http://localhost:5173" },
    });
    expect(health.status).toBe(200);
    expect(await health.text()).toBe("Foundora backend running");
    expect(health.headers.get("x-content-type-options")).toBe("nosniff");
    expect(health.headers.get("access-control-allow-origin")).toBe("http://localhost:5173");

    const badCors = await requestApp("/", {
      headers: { Origin: "https://unauthorized-site.example" },
    });
    expect(badCors.status).toBe(500);
    expect(badCors.headers.get("access-control-allow-origin")).toBeNull();

    const notFound = await requestApp("/api/does-not-exist");
    expect(notFound.status).toBe(404);
    expect(await notFound.json()).toEqual({ error: "Route not found" });
  });

  it("2. Register, Login, Create Item, Privacy Redaction, Ownership 403/200, and Delete round-trip", async () => {
    const badReg = await requestApp("/users/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Test", email: "not-email", password: "12" }),
    });
    expect(badReg.status).toBe(400);

    const regA = await requestApp("/users/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Owner A", email: "ownera@campus.edu", password: "password123" }),
    });
    expect(regA.status).toBe(201);

    const passwordHashB = await bcrypt.hash("password123", 4);
    const idB = new mongoose.Types.ObjectId();
    usersStore.set(idB.toString(), {
      _id: idB,
      name: "Other B",
      email: "otherb@campus.edu",
      role: "user",
      password: passwordHashB,
    });

    const loginA = await requestApp("/users/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "ownera@campus.edu", password: "password123" }),
    });
    expect(loginA.status).toBe(200);
    const { token: tokenA } = await loginA.json();
    expect(tokenA).toBeTruthy();

    const loginB = await requestApp("/users/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "otherb@campus.edu", password: "password123" }),
    });
    const { token: tokenB } = await loginB.json();

    const unauthPost = await requestApp("/api/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "lost", title: "Keys" }),
    });
    expect(unauthPost.status).toBe(401);

    const badTokenPost = await requestApp("/api/items", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer invalid.jwt.token" },
      body: JSON.stringify({ type: "lost", title: "Keys" }),
    });
    expect(badTokenPost.status).toBe(403);

    const createdRes = await requestApp("/api/items", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        type: "found",
        title: "Silver MacBook",
        description: "Found near Library 9876543210",
        locationText: "Central Library",
        privateDetails: "Serial XZ99",
        contactName: "Owner A Secret",
        contactPhone: "9876543210",
      }),
    });
    expect(createdRes.status).toBe(201);
    const created = await createdRes.json();
    expect(created.privateDetails).toBeUndefined();
    expect(created.embedding).toBeUndefined();

    const publicListRes = await requestApp("/api/items?page=1&limit=6");
    expect(publicListRes.status).toBe(200);
    const publicList = await publicListRes.json();
    expect(publicList.items).toHaveLength(1);
    expect(publicList.items[0].contactPhone).toBeUndefined();
    expect(publicList.items[0].privateDetails).toBeUndefined();

    const badIdRes = await requestApp("/api/items/invalid-id");
    expect(badIdRes.status).toBe(400);

    const upd403 = await requestApp(`/api/items/${created._id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ title: "Tampered" }),
    });
    expect(upd403.status).toBe(403);

    const del403 = await requestApp(`/api/items/${created._id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    expect(del403.status).toBe(403);

    const upd200 = await requestApp(`/api/items/${created._id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ title: "Silver MacBook Pro" }),
    });
    expect(upd200.status).toBe(200);
    expect((await upd200.json()).title).toBe("Silver MacBook Pro");

    const del200 = await requestApp(`/api/items/${created._id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(del200.status).toBe(200);
  });

  it("3. Persistent /uploads/:filename endpoint serves MongoDB UploadAsset bytes and returns 404 when missing", async () => {
    const samplePng = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    assetsStore.set("persisted-test.png", {
      filename: "persisted-test.png",
      contentType: "image/png",
      data: samplePng,
    });

    const hit = await requestApp("/uploads/persisted-test.png");
    expect(hit.status).toBe(200);
    expect(hit.headers.get("content-type")).toContain("image/png");
    expect(hit.headers.get("cache-control")).toContain("immutable");
    const received = Buffer.from(await hit.arrayBuffer());
    expect(received.equals(samplePng)).toBe(true);

    const miss = await requestApp("/uploads/does-not-exist-123.png");
    expect(miss.status).toBe(404);
  });

  it("4. Match mark-returned enforces participant ownership and updates both items to claimed", async () => {
    const ownerLost = new mongoose.Types.ObjectId();
    const ownerFound = new mongoose.Types.ObjectId();
    const stranger = new mongoose.Types.ObjectId();
    const hash = await bcrypt.hash("password123", 4);

    for (const [id, email] of [
      [ownerLost, "lost@campus.edu"],
      [ownerFound, "found@campus.edu"],
      [stranger, "stranger@campus.edu"],
    ]) {
      usersStore.set(id.toString(), { _id: id, name: email, email, role: "user", password: hash });
    }

    const lostId = new mongoose.Types.ObjectId();
    const foundId = new mongoose.Types.ObjectId();
    const matchId = new mongoose.Types.ObjectId();

    itemsStore.set(lostId.toString(), { _id: lostId, ownerId: ownerLost, status: "open" });
    itemsStore.set(foundId.toString(), { _id: foundId, ownerId: ownerFound, status: "open" });
    matchesStore.set(matchId.toString(), {
      _id: matchId,
      lostItemId: lostId,
      foundItemId: foundId,
      status: "verified",
      save: vi.fn(async function () {
        return this;
      }),
    });

    const loginStranger = await requestApp("/users/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "stranger@campus.edu", password: "password123" }),
    });
    const { token: strangerToken } = await loginStranger.json();

    const forbidden = await requestApp(`/api/matches/${matchId}/mark-returned`, {
      method: "POST",
      headers: { Authorization: `Bearer ${strangerToken}` },
    });
    expect(forbidden.status).toBe(403);

    const loginLost = await requestApp("/users/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "lost@campus.edu", password: "password123" }),
    });
    const { token: lostToken } = await loginLost.json();

    const ok = await requestApp(`/api/matches/${matchId}/mark-returned`, {
      method: "POST",
      headers: { Authorization: `Bearer ${lostToken}` },
    });
    expect(ok.status).toBe(200);
    expect(itemsStore.get(lostId.toString()).status).toBe("claimed");
    expect(itemsStore.get(foundId.toString()).status).toBe("claimed");
  });
});
