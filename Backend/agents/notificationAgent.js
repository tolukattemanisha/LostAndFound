import Notification from "../models/Notification.js";

export const notifyMatch = async ({ match, lostItem, foundItem }) => {
  if (!match || !lostItem || !foundItem) return [];

  const notifications = [
    {
      userId: lostItem.ownerId,
      matchId: match._id,
      message: `Possible match (${match.score}%) found for your lost item "${lostItem.title}".`,
    },
    {
      userId: foundItem.ownerId,
      matchId: match._id,
      message: `Possible match (${match.score}%) found for the found item "${foundItem.title}" you reported.`,
    },
  ];

  const created = [];
  for (const entry of notifications) {
    try {
      const existing = await Notification.findOne({
        userId: entry.userId,
        matchId: entry.matchId,
      });

      if (!existing) {
        const doc = await Notification.create(entry);
        created.push(doc);
      }
    } catch (error) {
      if (error?.code !== 11000) {
        console.error("[NotificationAgent] Failed:", error.message);
      }
    }
  }

  return created;
};
