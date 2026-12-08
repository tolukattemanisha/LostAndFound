import AgentLog from "../models/AgentLog.js";
import Item from "../models/Item.js";
import Match from "../models/Match.js";
import Notification from "../models/Notification.js";
import { toPublicItemDTO } from "../utils/privacy.js";
import { runPipeline } from "../agents/orchestrator.js";

const formatSideForRequester = (itemDoc, requesterId) => {
  if (!itemDoc) return null;
  const isOwner = itemDoc.ownerId?.toString() === requesterId;
  if (isOwner) {
    return {
      _id: itemDoc._id,
      image: itemDoc.image || "",
      title: itemDoc.title,
      category: itemDoc.aiAttributes?.category || "other",
      description: itemDoc.description || "",
      type: itemDoc.type,
      date: itemDoc.date,
      locationText: itemDoc.locationText || itemDoc.reportedAt || "",
      status: itemDoc.status || "open",
      isOwner: true,
    };
  }
  return {
    ...toPublicItemDTO(itemDoc),
    isOwner: false,
  };
};

const normStr = (v) => String(v || "").trim().toLowerCase();

const computeSharedAttributes = (lostItem, foundItem) => {
  if (!lostItem || !foundItem) return [];
  const a = lostItem.aiAttributes || {};
  const b = foundItem.aiAttributes || {};
  const shared = [];

  const catA = normStr(a.category);
  const catB = normStr(b.category);
  if (catA && catA === catB) {
    shared.push(`Category: ${catA}`);
  }

  const subA = normStr(a.subcategory);
  const subB = normStr(b.subcategory);
  if (subA && subA === subB) {
    shared.push(`Subcategory: ${subA}`);
  }

  const brandA = normStr(a.brand);
  const brandB = normStr(b.brand);
  if (brandA && brandB && (brandA === brandB || brandA.includes(brandB) || brandB.includes(brandA))) {
    shared.push(`Brand: ${a.brand}`);
  }

  const colorsA = new Set((a.colors || []).map(normStr).filter(Boolean));
  const sharedColors = (b.colors || []).map(normStr).filter((c) => colorsA.has(c));
  if (sharedColors.length > 0) {
    shared.push(`Colors: ${Array.from(new Set(sharedColors)).join(", ")}`);
  }

  const matA = normStr(a.material);
  const matB = normStr(b.material);
  if (matA && matA === matB) {
    shared.push(`Material: ${matA}`);
  }

  return shared;
};

const formatMatchForRequester = (m, requesterId) => ({
  _id: m._id,
  score: m.score,
  breakdown: m.breakdown,
  sharedAttributes: computeSharedAttributes(m.lostItemId, m.foundItemId),
  reason: m.reason,
  imageVerdict: m.imageVerdict,
  status: m.status,
  createdAt: m.createdAt,
  lostItem: formatSideForRequester(m.lostItemId, requesterId),
  foundItem: formatSideForRequester(m.foundItemId, requesterId),
});

// GET /api/matches/mine
export const getMyMatches = async (req, res) => {
  try {
    const userId = req.authUser.id;
    const myItems = await Item.find({ ownerId: userId }).select("_id");
    const myItemIds = myItems.map((i) => i._id);

    if (myItemIds.length === 0) {
      return res.status(200).json([]);
    }

    const matches = await Match.find({
      $or: [
        { lostItemId: { $in: myItemIds } },
        { foundItemId: { $in: myItemIds } },
      ],
    })
      .populate("lostItemId")
      .populate("foundItemId")
      .sort({ score: -1, createdAt: -1 })
      .lean();

    const sanitized = matches.map((m) => formatMatchForRequester(m, userId));

    return res.status(200).json(sanitized);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// GET /api/items/:id/matches (owner only)
export const getMatchesForItem = async (req, res) => {
  try {
    const item = await Item.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ message: "Item not found" });
    }
    if (item.ownerId.toString() !== req.authUser.id) {
      return res.status(403).json({ message: "Not authorized" });
    }

    const field = item.type === "lost" ? "lostItemId" : "foundItemId";
    const matches = await Match.find({ [field]: item._id })
      .populate("lostItemId")
      .populate("foundItemId")
      .sort({ score: -1, createdAt: -1 })
      .lean();

    const sanitized = matches.map((m) => {
      const otherItem = item.type === "lost" ? m.foundItemId : m.lostItemId;
      return {
        _id: m._id,
        score: m.score,
        breakdown: m.breakdown,
        reason: m.reason,
        imageVerdict: m.imageVerdict,
        status: m.status,
        createdAt: m.createdAt,
        counterpartItem: toPublicItemDTO(otherItem),
      };
    });

    return res.status(200).json(sanitized);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// GET /api/notifications
export const getMyNotifications = async (req, res) => {
  try {
    const notifications = await Notification.find({ userId: req.authUser.id })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const unreadCount = notifications.filter((n) => !n.read).length;

    return res.status(200).json({ notifications, unreadCount });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// PATCH /api/notifications/:id/read
export const markNotificationRead = async (req, res) => {
  try {
    const notification = await Notification.findById(req.params.id);
    if (!notification) {
      return res.status(404).json({ message: "Notification not found" });
    }
    if (notification.userId.toString() !== req.authUser.id) {
      return res.status(403).json({ message: "Not authorized" });
    }

    notification.read = true;
    await notification.save();

    return res.status(200).json(notification);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// GET /api/items/:id/agent-log (owner only)
export const getItemAgentLog = async (req, res) => {
  try {
    const item = await Item.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ message: "Item not found" });
    }
    if (item.ownerId.toString() !== req.authUser.id) {
      return res.status(403).json({ message: "Not authorized" });
    }

    const logs = await AgentLog.find({ itemId: item._id }).sort({ createdAt: 1 }).lean();
    return res.status(200).json(logs);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// POST /api/items/:id/reprocess (owner only)
export const reprocessItem = async (req, res) => {
  try {
    const item = await Item.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ message: "Item not found" });
    }
    if (item.ownerId.toString() !== req.authUser.id) {
      return res.status(403).json({ message: "Not authorized" });
    }

    await runPipeline(item._id);

    const [updatedItem, agentLogs] = await Promise.all([
      Item.findById(item._id).select("+privateDetails"),
      AgentLog.find({ itemId: item._id }).sort({ createdAt: 1 }),
    ]);

    return res.status(200).json({
      message: "Reprocess complete",
      item: updatedItem ? { ...updatedItem.toObject(), isOwner: true } : null,
      agentLogs,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// POST /api/items/:id/find-matches (owner only)
export const findMatchesForItem = async (req, res) => {
  try {
    const item = await Item.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ message: "Item not found" });
    }
    if (item.ownerId.toString() !== req.authUser.id) {
      return res.status(403).json({ message: "Not authorized" });
    }

    const result = await runPipeline(item._id);
    const comparedCount = result?.comparedCount ?? 0;
    const bestScore = result?.bestScore ?? 0;

    const field = item.type === "lost" ? "lostItemId" : "foundItemId";
    const populatedMatches = await Match.find({ [field]: item._id })
      .populate("lostItemId")
      .populate("foundItemId")
      .sort({ score: -1, createdAt: -1 })
      .lean();

    const sanitizedMatches = populatedMatches.map((m) =>
      formatMatchForRequester(m, req.authUser.id)
    );

    return res.status(200).json({
      itemId: item._id,
      title: item.title,
      oppositeType: item.type === "lost" ? "found" : "lost",
      comparedCount,
      bestScore,
      matches: sanitizedMatches,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
