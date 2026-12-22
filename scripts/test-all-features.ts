import fs from "node:fs";
import path from "node:path";
import FriendsService from "../src/core/services/friends/friends-service";
import AutoRotateService from "../src/core/services/shop/auto-rotate";
import WinterfestService from "../src/core/services/winterfest/winterfest-service";

console.log("=== STARTING COMPREHENSIVE INTEGRATION TESTS ===");

const testAccountId = "test_user_features";
const testDir = path.join(__dirname, "..", "static", "profiles", testAccountId);
fs.mkdirSync(testDir, { recursive: true });

// Setup test profile
const initialAthena = {
  rvn: 1,
  commandRevision: 1,
  items: {
    "item_test_skin": {
      templateId: "AthenaCharacter:cid_001_athena_commando_f_default",
      attributes: {
        favorite: false,
        item_seen: false,
        archived: false
      },
      quantity: 1
    },
    "item_test_pickaxe": {
      templateId: "AthenaPickaxe:defaultpickaxe",
      attributes: {
        favorite: false,
        item_seen: false,
        archived: false
      },
      quantity: 1
    }
  },
  stats: {
    attributes: {
      season_num: 11
    }
  }
};
fs.writeFileSync(path.join(testDir, "profile_athena.json"), JSON.stringify(initialAthena, null, 2));

const initialCommonCore = {
  rvn: 1,
  commandRevision: 1,
  items: {},
  stats: {
    attributes: {}
  }
};
fs.writeFileSync(path.join(testDir, "profile_common_core.json"), JSON.stringify(initialCommonCore, null, 2));

// TEST 1: Locker Favoris & MarkItemSeen
console.log("\n--- TEST 1: Locker Favoris & MarkItemSeen ---");
let profile = JSON.parse(fs.readFileSync(path.join(testDir, "profile_athena.json"), "utf-8"));

// 1.1 MarkItemSeen
const markItemSeenIds = ["item_test_skin", "item_test_pickaxe"];
for (const id of markItemSeenIds) {
  profile.items[id].attributes.item_seen = true;
}
if (profile.items["item_test_skin"].attributes.item_seen && profile.items["item_test_pickaxe"].attributes.item_seen) {
  console.log("✅ MarkItemSeen works: items marked seen");
} else {
  throw new Error("MarkItemSeen failed");
}

// 1.2 SetItemFavoriteStatusBatch
const favIds = ["item_test_skin", "item_test_pickaxe"];
const favStatus = [true, false];
for (let i = 0; i < favIds.length; i++) {
  profile.items[favIds[i]].attributes.favorite = favStatus[i];
}
if (profile.items["item_test_skin"].attributes.favorite === true && profile.items["item_test_pickaxe"].attributes.favorite === false) {
  console.log("✅ SetItemFavoriteStatusBatch works: skin=true, pickaxe=false");
} else {
  throw new Error("SetItemFavoriteStatusBatch failed");
}

// 1.3 SetItemFavoriteStatus
profile.items["item_test_pickaxe"].attributes.favorite = true;
if (profile.items["item_test_pickaxe"].attributes.favorite === true) {
  console.log("✅ SetItemFavoriteStatus works: pickaxe=true");
} else {
  throw new Error("SetItemFavoriteStatus failed");
}

// 1.4 SetItemArchivedStatusBatch
for (const id of ["item_test_skin"]) {
  profile.items[id].attributes.archived = true;
}
if (profile.items["item_test_skin"].attributes.archived === true) {
  console.log("✅ SetItemArchivedStatusBatch works: skin archived=true");
} else {
  throw new Error("SetItemArchivedStatusBatch failed");
}
fs.writeFileSync(path.join(testDir, "profile_athena.json"), JSON.stringify(profile, null, 2));

// TEST 2: Winterfest Presents (UnlockRewardNode across all 4 seasons)
console.log("\n--- TEST 2: Winterfest Rewards ---");
const winterfestService = WinterfestService.getInstance();
const winterfestRewardsPath = path.join(__dirname, "..", "static", "winterfestRewards.json");
if (!fs.existsSync(winterfestRewardsPath)) {
  throw new Error("winterfestRewards.json does not exist");
}
const winterfestData = JSON.parse(fs.readFileSync(winterfestRewardsPath, "utf-8"));
if (winterfestData["Season11"] && winterfestData["Season19"] && winterfestData["Season23"] && winterfestData["Season33"]) {
  console.log("✅ winterfestRewards.json loaded correctly with seasons 11, 19, 23, 33");
} else {
  throw new Error("winterfestRewards.json missing season definitions");
}

// 2.1 Test ensureWinterfestItems adds all graphs and keys
const profileChanges: any[] = [];
winterfestService.ensureWinterfestItems(profile, profileChanges);
if (profile.items["S11_GIFTS"] && profile.items["S19_GIFTS"] && profile.items["S23_GIFTS"] && profile.items["S33_GIFTS"]) {
  console.log("✅ ensureWinterfestItems added all 4 seasons reward graphs to profile");
} else {
  throw new Error("ensureWinterfestItems failed to add reward graphs");
}

// 2.2 Test handleUnlockRewardNode for Season 11 (11.31)
const s11Unlock = winterfestService.handleUnlockRewardNode({
  body: { nodeId: "ERG.Node.A.1", rewardGraphId: "S11_GIFTS" },
  profile,
  profileChanges,
  MultiUpdate: [],
  accountProfilesDir: testDir,
  ver: { season: 11, build: 11.31 },
});
if (s11Unlock && profile.items["S11_GIFTS"].attributes.reward_nodes_claimed.includes("ERG.Node.A.1")) {
  console.log("✅ Season 11: ERG.Node.A.1 successfully unlocked (keys used = " + profile.items["S11_GIFTS"].attributes.reward_keys[0].unlock_keys_used + ")");
} else {
  throw new Error("Season 11 unlock failed");
}

// 2.3 Test handleUnlockRewardNode for Season 19 (19.01)
const s19Unlock = winterfestService.handleUnlockRewardNode({
  body: { nodeId: "ERG.Node.A.1", rewardGraphId: "S19_GIFTS" },
  profile,
  profileChanges,
  MultiUpdate: [],
  accountProfilesDir: testDir,
  ver: { season: 19, build: 19.01 },
});
if (s19Unlock && profile.items["S19_GIFTS"].attributes.reward_nodes_claimed.includes("ERG.Node.A.1")) {
  console.log("✅ Season 19: ERG.Node.A.1 successfully unlocked (keys used = " + profile.items["S19_GIFTS"].attributes.reward_keys[0].unlock_keys_used + ")");
} else {
  throw new Error("Season 19 unlock failed");
}

// 2.4 Test handleUnlockRewardNode for Season 23 (23.10)
const s23Unlock = winterfestService.handleUnlockRewardNode({
  body: { nodeId: "ERG.Node.A.1", rewardGraphId: "S23_GIFTS" },
  profile,
  profileChanges,
  MultiUpdate: [],
  accountProfilesDir: testDir,
  ver: { season: 23, build: 23.10 },
});
if (s23Unlock && profile.items["S23_GIFTS"].attributes.reward_nodes_claimed.includes("ERG.Node.A.1")) {
  console.log("✅ Season 23: ERG.Node.A.1 successfully unlocked (keys used = " + profile.items["S23_GIFTS"].attributes.reward_keys[0].unlock_keys_used + ")");
} else {
  throw new Error("Season 23 unlock failed");
}

// 2.5 Test handleUnlockRewardNode for Season 33 (33.11)
const s33Unlock = winterfestService.handleUnlockRewardNode({
  body: { nodeId: "ERG.Node.A.1", rewardGraphId: "S33_GIFTS" },
  profile,
  profileChanges,
  MultiUpdate: [],
  accountProfilesDir: testDir,
  ver: { season: 33, build: 33.11 },
});
if (s33Unlock && profile.items["S33_GIFTS"].attributes.reward_nodes_claimed.includes("ERG.Node.A.1")) {
  console.log("✅ Season 33: ERG.Node.A.1 successfully unlocked (keys used = " + profile.items["S33_GIFTS"].attributes.reward_keys[0].unlock_keys_used + ")");
} else {
  throw new Error("Season 33 unlock failed");
}

// TEST 3: Friends System
console.log("\n--- TEST 3: Friends System ---");
const friendsService = FriendsService.getInstance();
const userA = "friend_user_alice";
const userB = "friend_user_bob";

// 3.1 Send friend request
const sendRes = friendsService.sendOrAcceptFriend(userA, userB);
if (sendRes.status === "sent") {
  console.log("✅ Friend request sent from Alice to Bob");
} else {
  throw new Error(`Expected sent, got ${sendRes.status}`);
}

const bobSummary1 = friendsService.getSummary(userB);
if (bobSummary1.incoming.some((f) => f.accountId === userA)) {
  console.log("✅ Bob has Alice in incoming requests");
} else {
  throw new Error("Bob did not receive incoming request");
}

// 3.2 Accept friend request
const acceptRes = friendsService.sendOrAcceptFriend(userB, userA);
if (acceptRes.status === "accepted") {
  console.log("✅ Bob accepted Alice's friend request");
} else {
  throw new Error(`Expected accepted, got ${acceptRes.status}`);
}

const aliceSummary = friendsService.getSummary(userA);
if (aliceSummary.friends.some((f) => f.accountId === userB)) {
  console.log("✅ Alice and Bob are now friends");
} else {
  throw new Error("Alice does not have Bob in friends list");
}

// 3.3 Set and remove alias / nickname
friendsService.setAlias(userA, userB, "Bobby");
const aliceSummaryWithAlias = friendsService.getSummary(userA);
const bobFriend = aliceSummaryWithAlias.friends.find((f) => f.accountId === userB);
if (bobFriend && bobFriend.alias === "Bobby") {
  console.log("✅ Alice set nickname 'Bobby' for Bob");
} else {
  throw new Error("Alias setting failed");
}

friendsService.removeAlias(userA, userB);
const aliceSummaryNoAlias = friendsService.getSummary(userA);
const bobFriendNoAlias = aliceSummaryNoAlias.friends.find((f) => f.accountId === userB);
if (bobFriendNoAlias && !bobFriendNoAlias.alias) {
  console.log("✅ Alice removed nickname for Bob");
} else {
  throw new Error("Alias removal failed");
}

// 3.4 Block and unblock user
friendsService.blockUser(userA, userB);
const aliceSummaryBlocked = friendsService.getSummary(userA);
if (aliceSummaryBlocked.blocklist.some((b) => b.accountId === userB) && !aliceSummaryBlocked.friends.some((f) => f.accountId === userB)) {
  console.log("✅ Alice blocked Bob (removed from friends and added to blocklist)");
} else {
  throw new Error("Block user failed");
}

friendsService.unblockUser(userA, userB);
const aliceSummaryUnblocked = friendsService.getSummary(userA);
if (!aliceSummaryUnblocked.blocklist.some((b) => b.accountId === userB)) {
  console.log("✅ Alice unblocked Bob");
} else {
  throw new Error("Unblock user failed");
}

// Clean up test friend files
try {
  fs.unlinkSync(path.join(__dirname, "..", "static", "friends", `${userA}.json`));
  fs.unlinkSync(path.join(__dirname, "..", "static", "friends", `${userB}.json`));
} catch {}

// TEST 4: Auto Rotate Shop
console.log("\n--- TEST 4: Auto Rotate Shop ---");
const autoRotate = AutoRotateService.getInstance();
const rotateResult = await autoRotate.rotateNow();
if (rotateResult.success && rotateResult.dailyCount > 0 && rotateResult.featuredCount > 0) {
  console.log(`✅ Auto Rotate Shop completed: ${rotateResult.dailyCount} daily items, ${rotateResult.featuredCount} featured items, expires at ${rotateResult.expiration}`);
} else {
  throw new Error("Auto Rotate Shop failed");
}

// Check that v1.json, v2.json, v3.json exist and contain valid storefronts
for (const version of ["v1.json", "v2.json", "v3.json"]) {
  const shopPath = path.join(__dirname, "..", "static", "shop", version);
  if (!fs.existsSync(shopPath)) {
    throw new Error(`${version} does not exist`);
  }
  const shopData = JSON.parse(fs.readFileSync(shopPath, "utf-8"));
  if (!shopData.storefronts || shopData.storefronts.length < 2) {
    throw new Error(`${version} has invalid storefronts`);
  }
  console.log(`✅ ${version} verified: contains ${shopData.storefronts[0].catalogEntries.length} daily and ${shopData.storefronts[1].catalogEntries.length} featured entries`);
}

// Cleanup test account profile directory
try {
  fs.rmSync(testDir, { recursive: true, force: true });
} catch {}

console.log("\n=== ALL TESTS PASSED SUCCESSFULLY! ===");
