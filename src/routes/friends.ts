import type { Hono } from "hono";
import jwt from "jsonwebtoken";
import FriendsService from "../core/services/friends/friends-service";

const friendsService = FriendsService.getInstance();

function getSenderAccountId(c: any, fallbackParam?: string): string {
  const auth = c.req.header("authorization") || "";
  if (auth) {
    try {
      const token = auth.replace(/bearer /i, "").replace("eg1~", "");
      const decoded: any = jwt.decode(token);
      if (decoded && (decoded.email || decoded.sub || decoded.account_id)) {
        return decoded.email || decoded.sub || decoded.account_id;
      }
    } catch {}
  }
  return fallbackParam || "vyne";
}

export default function (app: Hono) {
  // Settings
  app.get("/friends/api/v1/:accountId/settings", async (c) => {
    return c.json({});
  });

  // Blocklist
  app.get("/friends/api/v1/:accountId/blocklist", async (c) => {
    const accountId = c.req.param("accountId");
    const friends = friendsService.getFriends(accountId);
    return c.json(friends.list.blocked.map((b) => ({ accountId: b.accountId })));
  });

  app.get("/friends/api/public/blocklist/:accountId", async (c) => {
    const accountId = c.req.param("accountId");
    const friends = friendsService.getFriends(accountId);
    return c.json({
      blockedUsers: friends.list.blocked.map((b) => b.accountId),
    });
  });

  // Recent players
  app.get("/friends/api/public/list/fortnite/:accountId/recentPlayers", async (c) => {
    return c.json([]);
  });

  // Summary
  app.get("/friends/api/v1/:accountId/summary", async (c) => {
    const paramAccountId = c.req.param("accountId");
    const senderId = getSenderAccountId(c, paramAccountId);
    const summary = friendsService.getSummary(senderId);
    return c.json(summary);
  });

  // Legacy friends list
  app.get("/friends/api/public/friends/:accountId", async (c) => {
    const paramAccountId = c.req.param("accountId");
    const senderId = getSenderAccountId(c, paramAccountId);
    const friendsList = friendsService.getLegacyFriends(senderId);
    return c.json(friendsList);
  });

  // Alias / Nicknames
  app.get("/friends/api/v1/:accountId/friends/:friendId/alias", async (c) => {
    const accountId = getSenderAccountId(c, c.req.param("accountId"));
    const friendId = c.req.param("friendId");
    const friends = friendsService.getFriends(accountId);
    const friend = friends.list.accepted.find((f) => f.accountId === friendId);
    return c.json({ alias: friend?.alias || "" });
  });

  app.put("/friends/api/v1/:accountId/friends/:friendId/alias", async (c) => {
    const accountId = getSenderAccountId(c, c.req.param("accountId"));
    const friendId = c.req.param("friendId");
    const body = await c.req.json().catch(() => ({}));
    const alias = body.alias || "";
    friendsService.setAlias(accountId, friendId, alias);
    return c.body(null, 204);
  });

  app.post("/friends/api/v1/:accountId/friends/:friendId/alias", async (c) => {
    const accountId = getSenderAccountId(c, c.req.param("accountId"));
    const friendId = c.req.param("friendId");
    const body = await c.req.json().catch(() => ({}));
    const alias = body.alias || "";
    friendsService.setAlias(accountId, friendId, alias);
    return c.body(null, 204);
  });

  app.delete("/friends/api/v1/:accountId/friends/:friendId/alias", async (c) => {
    const accountId = getSenderAccountId(c, c.req.param("accountId"));
    const friendId = c.req.param("friendId");
    friendsService.removeAlias(accountId, friendId);
    return c.body(null, 204);
  });

  // Send or Accept friend request
  app.post("/friends/api/v1/:accountId/friends/:receiverId", async (c) => {
    const senderId = getSenderAccountId(c, c.req.param("accountId"));
    const receiverId = c.req.param("receiverId");
    friendsService.sendOrAcceptFriend(senderId, receiverId);
    return c.body(null, 204);
  });

  app.post("/friends/api/public/friends/:accountId/:receiverId", async (c) => {
    const senderId = getSenderAccountId(c, c.req.param("accountId"));
    const receiverId = c.req.param("receiverId");
    friendsService.sendOrAcceptFriend(senderId, receiverId);
    return c.body(null, 204);
  });

  // Delete friend or cancel request
  app.delete("/friends/api/v1/:accountId/friends/:receiverId", async (c) => {
    const senderId = getSenderAccountId(c, c.req.param("accountId"));
    const receiverId = c.req.param("receiverId");
    friendsService.deleteFriend(senderId, receiverId);
    return c.body(null, 204);
  });

  app.delete("/friends/api/public/friends/:accountId/:receiverId", async (c) => {
    const senderId = getSenderAccountId(c, c.req.param("accountId"));
    const receiverId = c.req.param("receiverId");
    friendsService.deleteFriend(senderId, receiverId);
    return c.body(null, 204);
  });

  // Block friend
  app.post("/friends/api/v1/:accountId/blocklist/:receiverId", async (c) => {
    const senderId = getSenderAccountId(c, c.req.param("accountId"));
    const receiverId = c.req.param("receiverId");
    friendsService.blockUser(senderId, receiverId);
    return c.body(null, 204);
  });

  app.post("/friends/api/public/blocklist/:accountId/:receiverId", async (c) => {
    const senderId = getSenderAccountId(c, c.req.param("accountId"));
    const receiverId = c.req.param("receiverId");
    friendsService.blockUser(senderId, receiverId);
    return c.body(null, 204);
  });

  // Unblock friend
  app.delete("/friends/api/v1/:accountId/blocklist/:receiverId", async (c) => {
    const senderId = getSenderAccountId(c, c.req.param("accountId"));
    const receiverId = c.req.param("receiverId");
    friendsService.unblockUser(senderId, receiverId);
    return c.body(null, 204);
  });

  app.delete("/friends/api/public/blocklist/:accountId/:receiverId", async (c) => {
    const senderId = getSenderAccountId(c, c.req.param("accountId"));
    const receiverId = c.req.param("receiverId");
    friendsService.unblockUser(senderId, receiverId);
    return c.body(null, 204);
  });
}
