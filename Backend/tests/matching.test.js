import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import test from "node:test";
import { config } from "dotenv";
import mongoose from "mongoose";

const BACKEND_DIR = path.resolve(import.meta.dirname, "..");
config({ path: path.join(BACKEND_DIR, ".env") });

const TEST_PORT = 3099;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const waitForServer = async () => {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`${BASE_URL}/`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await sleep(500);
  }
  throw new Error("Test server did not start in time");
};

const registerAndLogin = async (name, email, password = "password123") => {
  const regRes = await fetch(`${BASE_URL}/users/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, email, password }),
  });
  assert.equal(regRes.status, 201);

  const loginRes = await fetch(`${BASE_URL}/users/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(loginRes.status, 200);
  const data = await loginRes.json();
  return { token: data.token, user: data.loggedInUser };
};

const createItemWithPhoto = async ({
  token,
  imagePath,
  imageName,
  mimeType,
  fields,
}) => {
  const form = new FormData();
  for (const [key, val] of Object.entries(fields)) {
    form.append(key, val);
  }
  const bytes = fs.readFileSync(imagePath);
  form.append("image", new Blob([bytes], { type: mimeType }), imageName);

  const res = await fetch(`${BASE_URL}/api/items`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  assert.equal(res.status, 201);
  return res.json();
};

const waitForAgentPipeline = async (itemId, token) => {
  for (let i = 0; i < 60; i += 1) {
    const res = await fetch(`${BASE_URL}/api/items/${itemId}/agent-log`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const logs = await res.json();
      if (logs.some((l) => l.agent === "notificationAgent" || l.action === "pipeline_error")) {
        return logs;
      }
    }
    await sleep(1000);
  }
  throw new Error(`Timed out waiting for agent pipeline on item ${itemId}`);
};

test("Matching Agent: positive ASUS TUF laptop match & negative laptop vs cleanser test", { timeout: 120000 }, async () => {
  const serverProc = spawn(process.execPath, ["server.js"], {
    cwd: BACKEND_DIR,
    env: { ...process.env, PORT: String(TEST_PORT) },
    stdio: ["ignore", "pipe", "pipe"],
  });

  const createdItemIds = [];
  const createdUserEmails = [];
  const uploadedFiles = [];

  try {
    await waitForServer();

    const ts = Date.now();
    const founderEmail = `match_founder_${ts}@example.com`;
    const lostEmail = `match_lost_${ts}@example.com`;
    createdUserEmails.push(founderEmail, lostEmail);

    const founder = await registerAndLogin("Founder User", founderEmail);
    const lostOwner = await registerAndLogin("Lost Owner", lostEmail);

    const asusPath = path.join(BACKEND_DIR, "uploads", "files", "1796713582297-asus.webp");
    const cleanserPath = path.join(BACKEND_DIR, "uploads", "files", "1796713036627-minimalist.webp");

    // 1. Founder posts Found ASUS TUF Gaming Laptop + Found Minimalist Cleanser
    const foundLaptop = await createItemWithPhoto({
      token: founder.token,
      imagePath: asusPath,
      imageName: "found-asus.webp",
      mimeType: "image/webp",
      fields: {
        type: "found",
        title: "ASUS TUF Gaming Laptop",
        description: "Black ASUS TUF Gaming laptop with translucent WASD keys found on desk",
        locationText: "Reception",
        eventTime: "12:10 PM",
        collectFrom: "Security Desk",
        privateDetails: "Serial ending in 7788",
        contactName: "Founder Secret",
        contactPhone: "9876543210",
        date: new Date().toISOString().slice(0, 10),
      },
    });
    createdItemIds.push(foundLaptop._id);
    if (foundLaptop.image) uploadedFiles.push(foundLaptop.image);
    assert.equal(foundLaptop.locationText, "Reception");

    const foundCleanser = await createItemWithPhoto({
      token: founder.token,
      imagePath: cleanserPath,
      imageName: "found-cleanser.webp",
      mimeType: "image/webp",
      fields: {
        type: "found",
        title: "Minimalist Salicylic Acid Cleanser",
        description: "White face wash bottle with black cap",
        locationText: "Hostel Block B",
        eventTime: "11:00 AM",
        contactName: "Founder Secret",
        contactPhone: "9876543210",
        date: new Date().toISOString().slice(0, 10),
      },
    });
    createdItemIds.push(foundCleanser._id);
    if (foundCleanser.image) uploadedFiles.push(foundCleanser.image);
    assert.equal(foundCleanser.locationText, "Hostel Block B");

    await waitForAgentPipeline(foundLaptop._id, founder.token);
    await waitForAgentPipeline(foundCleanser._id, founder.token);

    // 2. Lost owner posts Lost ASUS TUF Gaming Laptop
    const lostLaptop = await createItemWithPhoto({
      token: lostOwner.token,
      imagePath: asusPath,
      imageName: "lost-asus.webp",
      mimeType: "image/webp",
      fields: {
        type: "lost",
        title: "ASUS TUF Gaming Laptop",
        description: "Lost my black ASUS TUF Gaming laptop with translucent WASD keys near Reception",
        locationText: "Reception",
        eventTime: "10:00 AM",
        privateDetails: "Sticker under bottom bezel",
        contactName: "Lost Owner Secret",
        contactPhone: "9111122222",
        date: new Date().toISOString().slice(0, 10),
      },
    });
    createdItemIds.push(lostLaptop._id);
    if (lostLaptop.image) uploadedFiles.push(lostLaptop.image);
    assert.equal(lostLaptop.locationText, "Reception");

    const agentLogs = await waitForAgentPipeline(lostLaptop._id, lostOwner.token);
    console.log("AGENT_LOGS:", JSON.stringify(agentLogs, null, 2));
    assert.ok(agentLogs.some((l) => l.agent === "embeddingService"));
    assert.ok(agentLogs.some((l) => l.agent === "matchingAgent"));
    assert.ok(agentLogs.some((l) => l.agent === "notificationAgent"));

    // 3. Verify positive Match and negative Cleanser absence
    const matchesRes = await fetch(`${BASE_URL}/api/matches/mine`, {
      headers: { Authorization: `Bearer ${lostOwner.token}` },
    });
    assert.equal(matchesRes.status, 200);
    const myMatches = await matchesRes.json();

    const positiveMatch = myMatches.find(
      (m) => m.lostItem?._id === lostLaptop._id && m.foundItem?._id === foundLaptop._id
    );
    assert.ok(positiveMatch, "Expected lost ASUS TUF laptop to match found ASUS TUF laptop");
    assert.ok(positiveMatch.score >= 70, `Expected high match score, got ${positiveMatch.score}`);

    // Negative assertion: lost laptop vs found cleanser must NOT produce a match
    const cleanserMatch = myMatches.find(
      (m) => m.foundItem?._id === foundCleanser._id || m.lostItem?._id === foundCleanser._id
    );
    assert.equal(cleanserMatch, undefined, "Lost laptop vs found cleanser must produce no match");

    // Verify privacy: counterpart item in matches must NOT expose contactPhone/contactName/privateDetails/visibleText
    assert.equal("contactPhone" in positiveMatch.foundItem, false);
    assert.equal("contactName" in positiveMatch.foundItem, false);
    assert.equal("privateDetails" in positiveMatch.foundItem, false);
    assert.equal("aiAttributes" in positiveMatch.foundItem, false);

    // Print raw Match document from MongoDB
    await mongoose.connect(process.env.MONGO_URI);
    const rawMatchDoc = await mongoose.connection.db.collection("matches").findOne({
      lostItemId: new mongoose.Types.ObjectId(lostLaptop._id),
      foundItemId: new mongoose.Types.ObjectId(foundLaptop._id),
    });
    console.log("MATCH_DOCUMENT:", JSON.stringify(rawMatchDoc, null, 2));
    assert.ok(rawMatchDoc);

    // 4. Verify notifications for both owners and mark one read
    const notifLostRes = await fetch(`${BASE_URL}/api/notifications`, {
      headers: { Authorization: `Bearer ${lostOwner.token}` },
    });
    const notifLostData = await notifLostRes.json();
    assert.ok(notifLostData.unreadCount >= 1);

    const notifFounderRes = await fetch(`${BASE_URL}/api/notifications`, {
      headers: { Authorization: `Bearer ${founder.token}` },
    });
    const notifFounderData = await notifFounderRes.json();
    assert.ok(notifFounderData.unreadCount >= 1);

    const markRes = await fetch(
      `${BASE_URL}/api/notifications/${notifLostData.notifications[0]._id}/read`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${lostOwner.token}` },
      }
    );
    assert.equal(markRes.status, 200);
    const marked = await markRes.json();
    assert.equal(marked.read, true);
  } finally {
    serverProc.kill();

    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGO_URI);
    }
    const db = mongoose.connection.db;
    const objIds = createdItemIds.map((id) => new mongoose.Types.ObjectId(id));
    if (objIds.length > 0) {
      const matchDocs = await db.collection("matches").find({
        $or: [{ lostItemId: { $in: objIds } }, { foundItemId: { $in: objIds } }],
      }).toArray();
      const matchIds = matchDocs.map((m) => m._id);
      if (matchIds.length > 0) {
        await db.collection("notifications").deleteMany({ matchId: { $in: matchIds } });
        await db.collection("matches").deleteMany({ _id: { $in: matchIds } });
      }
      await db.collection("agentlogs").deleteMany({ itemId: { $in: objIds } });
      await db.collection("items").deleteMany({ _id: { $in: objIds } });
    }
    if (createdUserEmails.length > 0) {
      await db.collection("users").deleteMany({ email: { $in: createdUserEmails } });
    }
    await mongoose.disconnect();

    for (const img of uploadedFiles) {
      const f = path.join(BACKEND_DIR, "uploads", "files", path.basename(img));
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
  }
});
