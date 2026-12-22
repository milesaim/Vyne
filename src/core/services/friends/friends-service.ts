import fs from "node:fs";
import path from "node:path";

export interface FriendEntry {
  accountId: string;
  created: string;
  alias?: string;
  favorite?: boolean;
}

export interface FriendsList {
  accepted: FriendEntry[];
  incoming: FriendEntry[];
  outgoing: FriendEntry[];
  blocked: FriendEntry[];
}

export interface AccountFriends {
  accountId: string;
  created: string;
  list: FriendsList;
}

export class FriendsService {
  private static instance: FriendsService;
  private friendsDir: string;

  private constructor() {
    this.friendsDir = path.join(__dirname, "..", "..", "..", "..", "static", "friends");
    if (!fs.existsSync(this.friendsDir)) {
      fs.mkdirSync(this.friendsDir, { recursive: true });
    }
  }

  public static getInstance(): FriendsService {
    if (!FriendsService.instance) {
      FriendsService.instance = new FriendsService();
    }
    return FriendsService.instance;
  }

  private getFilePath(accountId: string): string {
    return path.join(this.friendsDir, `${accountId}.json`);
  }

  public getFriends(accountId: string): AccountFriends {
    const filePath = this.getFilePath(accountId);
    if (fs.existsSync(filePath)) {
      try {
        const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));
        if (!data.list) {
          data.list = { accepted: [], incoming: [], outgoing: [], blocked: [] };
        }
        if (!data.list.accepted) data.list.accepted = [];
        if (!data.list.incoming) data.list.incoming = [];
        if (!data.list.outgoing) data.list.outgoing = [];
        if (!data.list.blocked) data.list.blocked = [];
        return data;
      } catch (e) {
        // Fallback to fresh if corrupted
      }
    }

    const defaultFriends: AccountFriends = {
      accountId,
      created: new Date().toISOString(),
      list: {
        accepted: [],
        incoming: [],
        outgoing: [],
        blocked: [],
      },
    };
    this.saveFriends(defaultFriends);
    return defaultFriends;
  }

  public saveFriends(data: AccountFriends): void {
    const filePath = this.getFilePath(data.accountId);
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  }

  public sendOrAcceptFriend(
    fromId: string,
    toId: string
  ): { status: "sent" | "accepted" | "already" | "blocked" | "error" } {
    if (!fromId || !toId || fromId === toId) {
      return { status: "error" };
    }

    const from = this.getFriends(fromId);
    const to = this.getFriends(toId);

    // Check block list
    if (
      from.list.blocked.some((b) => b.accountId === toId) ||
      to.list.blocked.some((b) => b.accountId === fromId)
    ) {
      return { status: "blocked" };
    }

    // Check if already friends
    if (
      from.list.accepted.some((f) => f.accountId === toId) ||
      to.list.accepted.some((f) => f.accountId === fromId)
    ) {
      return { status: "already" };
    }

    const now = new Date().toISOString();

    // Check if there is an incoming request from toId to fromId -> Accept it!
    const incomingIndex = from.list.incoming.findIndex((i) => i.accountId === toId);
    if (incomingIndex !== -1) {
      from.list.incoming.splice(incomingIndex, 1);
      from.list.accepted.push({ accountId: toId, created: now, favorite: false, alias: "" });

      const outgoingIndex = to.list.outgoing.findIndex((o) => o.accountId === fromId);
      if (outgoingIndex !== -1) {
        to.list.outgoing.splice(outgoingIndex, 1);
      }
      to.list.accepted.push({ accountId: fromId, created: now, favorite: false, alias: "" });

      this.saveFriends(from);
      this.saveFriends(to);
      return { status: "accepted" };
    }

    // Otherwise send an outgoing request if not already pending
    if (!from.list.outgoing.some((o) => o.accountId === toId)) {
      from.list.outgoing.push({ accountId: toId, created: now, favorite: false });
    }
    if (!to.list.incoming.some((i) => i.accountId === fromId)) {
      to.list.incoming.push({ accountId: fromId, created: now, favorite: false });
    }

    this.saveFriends(from);
    this.saveFriends(to);
    return { status: "sent" };
  }

  public deleteFriend(fromId: string, toId: string): boolean {
    if (!fromId || !toId) return false;

    const from = this.getFriends(fromId);
    const to = this.getFriends(toId);

    from.list.accepted = from.list.accepted.filter((f) => f.accountId !== toId);
    from.list.incoming = from.list.incoming.filter((f) => f.accountId !== toId);
    from.list.outgoing = from.list.outgoing.filter((f) => f.accountId !== toId);

    to.list.accepted = to.list.accepted.filter((f) => f.accountId !== fromId);
    to.list.incoming = to.list.incoming.filter((f) => f.accountId !== fromId);
    to.list.outgoing = to.list.outgoing.filter((f) => f.accountId !== fromId);

    this.saveFriends(from);
    this.saveFriends(to);
    return true;
  }

  public blockUser(fromId: string, toId: string): boolean {
    if (!fromId || !toId || fromId === toId) return false;

    this.deleteFriend(fromId, toId);

    const from = this.getFriends(fromId);
    if (!from.list.blocked.some((b) => b.accountId === toId)) {
      from.list.blocked.push({ accountId: toId, created: new Date().toISOString() });
      this.saveFriends(from);
    }

    return true;
  }

  public unblockUser(fromId: string, toId: string): boolean {
    if (!fromId || !toId) return false;

    const from = this.getFriends(fromId);
    from.list.blocked = from.list.blocked.filter((b) => b.accountId !== toId);
    this.saveFriends(from);
    return true;
  }

  public setAlias(fromId: string, friendId: string, alias: string): boolean {
    if (!fromId || !friendId) return false;

    const from = this.getFriends(fromId);
    const friend = from.list.accepted.find((f) => f.accountId === friendId);
    if (friend) {
      friend.alias = alias;
      this.saveFriends(from);
      return true;
    }
    return false;
  }

  public removeAlias(fromId: string, friendId: string): boolean {
    return this.setAlias(fromId, friendId, "");
  }

  public getSummary(accountId: string) {
    const friends = this.getFriends(accountId);

    return {
      friends: friends.list.accepted.map((f) => ({
        accountId: f.accountId,
        groups: [],
        mutual: 0,
        alias: f.alias || "",
        note: "",
        favorite: f.favorite || false,
        created: f.created,
      })),
      incoming: friends.list.incoming.map((f) => ({
        accountId: f.accountId,
        mutual: 0,
        favorite: false,
        created: f.created,
      })),
      outgoing: friends.list.outgoing.map((f) => ({
        accountId: f.accountId,
        favorite: false,
      })),
      suggested: [],
      blocklist: friends.list.blocked.map((b) => ({
        accountId: b.accountId,
      })),
      settings: {
        acceptInvites: "public",
      },
    };
  }

  public getLegacyFriends(accountId: string) {
    const friends = this.getFriends(accountId);
    const result: any[] = [];

    friends.list.accepted.forEach((f) => {
      result.push({
        accountId: f.accountId,
        status: "ACCEPTED",
        direction: "OUTBOUND",
        created: f.created,
        favorite: f.favorite || false,
      });
    });

    friends.list.incoming.forEach((f) => {
      result.push({
        accountId: f.accountId,
        status: "PENDING",
        direction: "INBOUND",
        created: f.created,
        favorite: false,
      });
    });

    friends.list.outgoing.forEach((f) => {
      result.push({
        accountId: f.accountId,
        status: "PENDING",
        direction: "OUTBOUND",
        created: f.created,
        favorite: false,
      });
    });

    return result;
  }
}

export default FriendsService;
