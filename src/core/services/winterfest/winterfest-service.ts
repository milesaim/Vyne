import fs from "node:fs";
import path from "node:path";
import { v4 as uuidv4 } from "uuid";

export const WINTERFEST_DEFAULT_ITEMS: Record<string, any> = {
  "S11_GIFTS": {
    templateId: "AthenaRewardGraph:winterfest",
    attributes: {
      reward_nodes_claimed: [],
      unlock_epoch: "2019-12-18T14:00:00.000Z",
      unlock_keys_used: 0,
      player_random_seed: -2143043306,
      item_seen: false,
      player_state: [],
      reward_graph_purchased_timestamp: 1576677600000,
      reward_graph_purchased: true,
      reward_keys: [
        {
          static_key_template_id: "Token:athenawinterfest_key",
          static_key_max_count: 14,
          static_key_initial_count: 14,
          unlock_keys_used: 0,
        },
      ],
    },
    quantity: 1,
  },
  "S11_GIFT_KEY": {
    templateId: "Token:athenawinterfest_key",
    attributes: {
      max_level_bonus: 0,
      level: 1,
      item_seen: false,
      xp: 0,
      favorite: false,
    },
    quantity: 14,
  },
  "AthenaRewardEventGraphCosmetic:REG_ID_001_Winterfest": {
    templateId: "AthenaRewardEventGraphCosmetic:REG_ID_001_Winterfest",
    attributes: {
      max_level_bonus: 0,
      level: 1,
      item_seen: 1,
      xp: 0,
      variants: [
        {
          channel: "RibbonType",
          active: "Mat1",
          owned: ["Mat1", "Mat2"],
        },
        {
          channel: "RibbonColor",
          active: "Mat1",
          owned: ["Mat1", "Mat2", "Mat3", "Mat4", "Mat5", "Mat6", "Mat7"],
        },
        {
          channel: "WrappingColor",
          active: "Mat1",
          owned: ["Mat1", "Mat2", "Mat3", "Mat4", "Mat5", "Mat6"],
        },
        {
          channel: "NameTag",
          active: "Mat1",
          owned: ["Mat1", "Mat2", "Mat3", "Mat4", "Mat5", "Mat6"],
        },
        {
          channel: "WrappingStyle",
          active: "Mat1",
          owned: ["Mat1", "Mat2", "Mat3"],
        },
        {
          channel: "Random",
          active: "Stage1",
          owned: ["Stage1", "Stage2", "Stage3"],
        },
      ],
      favorite: false,
    },
    quantity: 1,
  },
  "S19_GIFTS": {
    templateId: "AthenaRewardGraph:s19_winterfest",
    attributes: {
      reward_nodes_claimed: [],
      unlock_epoch: "2021-12-16T13:52:10.000Z",
      unlock_keys_used: 0,
      player_random_seed: -2143043306,
      item_seen: false,
      player_state: [],
      reward_graph_purchased_timestamp: 1639693875638,
      reward_graph_purchased: true,
      reward_keys: [
        {
          static_key_template_id: "Token:athena_s19_winterfest_key",
          static_key_max_count: 14,
          static_key_initial_count: 14,
          unlock_keys_used: 0,
        },
      ],
    },
    quantity: 1,
  },
  "S19_GIFT_KEY": {
    templateId: "Token:athena_s19_winterfest_key",
    attributes: {
      max_level_bonus: 0,
      level: 1,
      item_seen: false,
      xp: 0,
      favorite: false,
    },
    quantity: 14,
  },
  "S23_GIFTS": {
    templateId: "AthenaRewardGraph:s23_winterfest",
    attributes: {
      reward_nodes_claimed: [],
      unlock_epoch: "2022-12-12T14:00:00.000Z",
      unlock_keys_used: 0,
      player_random_seed: -2143043306,
      item_seen: false,
      player_state: [],
      reward_graph_purchased_timestamp: 1670853600000,
      reward_graph_purchased: true,
      reward_keys: [
        {
          static_key_template_id: "Token:athena_s23_winterfest_key",
          static_key_max_count: 14,
          static_key_initial_count: 14,
          unlock_keys_used: 0,
        },
      ],
    },
    quantity: 1,
  },
  "S23_GIFT_KEY": {
    templateId: "Token:athena_s23_winterfest_key",
    attributes: {
      max_level_bonus: 0,
      level: 1,
      item_seen: false,
      xp: 0,
      favorite: false,
    },
    quantity: 14,
  },
  "S33_GIFTS": {
    templateId: "AthenaRewardGraph:s33_winterfest",
    attributes: {
      reward_nodes_claimed: [],
      unlock_epoch: "2024-12-19T14:00:00.000Z",
      unlock_keys_used: 0,
      player_random_seed: -2143043306,
      item_seen: false,
      player_state: [],
      reward_graph_purchased_timestamp: 1734616800000,
      reward_graph_purchased: true,
      reward_keys: [
        {
          static_key_template_id: "Token:athena_s33_winterfest_key",
          static_key_max_count: 14,
          static_key_initial_count: 14,
          unlock_keys_used: 0,
        },
      ],
    },
    quantity: 1,
  },
  "S33_GIFT_KEY": {
    templateId: "Token:athena_s33_winterfest_key",
    attributes: {
      max_level_bonus: 0,
      level: 1,
      item_seen: false,
      xp: 0,
      favorite: false,
    },
    quantity: 14,
  },
};

export class WinterfestService {
  private static instance: WinterfestService;
  private winterfestRewardsPath: string;

  private constructor() {
    this.winterfestRewardsPath = path.join(__dirname, "..", "..", "..", "..", "static", "winterfestRewards.json");
  }

  public static getInstance(): WinterfestService {
    if (!WinterfestService.instance) {
      WinterfestService.instance = new WinterfestService();
    }
    return WinterfestService.instance;
  }

  public ensureWinterfestItems(profile: any, profileChanges: any[]): boolean {
    if (!profile || !profile.items) return false;
    let modified = false;

    for (const [key, itemData] of Object.entries(WINTERFEST_DEFAULT_ITEMS)) {
      if (!profile.items[key]) {
        // Deep copy
        profile.items[key] = JSON.parse(JSON.stringify(itemData));
        profileChanges.push({
          changeType: "itemAdded",
          itemId: key,
          item: profile.items[key],
        });
        modified = true;
      }
    }

    return modified;
  }

  public handleUnlockRewardNode(params: {
    body: any;
    profile: any;
    profileChanges: any[];
    MultiUpdate: any[];
    accountProfilesDir: string;
    ver: any;
  }): boolean {
    const { body, profile, profileChanges, MultiUpdate, accountProfilesDir, ver } = params;

    if (!body.nodeId || !body.rewardGraphId) {
      return false;
    }

    let winterfestData: any = {};
    try {
      winterfestData = JSON.parse(fs.readFileSync(this.winterfestRewardsPath, "utf-8"));
    } catch (err) {}

    // Identify graph item
    let graphKey = body.rewardGraphId;
    if (!profile.items[graphKey]) {
      for (const k of Object.keys(profile.items)) {
        const item = profile.items[k];
        if (
          k.toLowerCase() === body.rewardGraphId.toLowerCase() ||
          item.templateId?.toLowerCase() === body.rewardGraphId.toLowerCase() ||
          item.templateId?.toLowerCase().includes(body.rewardGraphId.toLowerCase())
        ) {
          graphKey = k;
          break;
        }
      }
    }

    // Determine season key
    let seasonKey = `Season${ver.season}`;
    const graphLower = (body.rewardGraphId || "").toLowerCase();
    if (graphLower.includes("s19") || graphLower.includes("19") || ver.season === 19 || ver.build === 19.01) {
      seasonKey = "Season19";
    } else if (graphLower.includes("s23") || graphLower.includes("23") || ver.season === 23 || ver.build === 23.1 || ver.build === 23.10) {
      seasonKey = "Season23";
    } else if (graphLower.includes("s33") || graphLower.includes("33") || ver.season === 33 || ver.build === 33.11) {
      seasonKey = "Season33";
    } else if (graphLower.includes("s11") || graphLower.includes("11") || graphLower.includes("winterfest") || ver.season === 11 || ver.build === 11.31) {
      seasonKey = "Season11";
    }

    const seasonRewards = winterfestData[seasonKey] || winterfestData["Season11"];
    const nodeRewards: string[] = (seasonRewards && seasonRewards[body.nodeId]) || [];

    // Ensure reward graph item exists
    if (!profile.items[graphKey]) {
      const defaultGraphKey = seasonKey === "Season19" ? "S19_GIFTS" : (seasonKey === "Season23" ? "S23_GIFTS" : (seasonKey === "Season33" ? "S33_GIFTS" : "S11_GIFTS"));
      profile.items[graphKey] = JSON.parse(JSON.stringify(WINTERFEST_DEFAULT_ITEMS[defaultGraphKey] || WINTERFEST_DEFAULT_ITEMS["S11_GIFTS"]));
      profileChanges.push({
        changeType: "itemAdded",
        itemId: graphKey,
        item: profile.items[graphKey],
      });
    }

    const graphItem = profile.items[graphKey];
    if (!graphItem.attributes) graphItem.attributes = {};
    if (!Array.isArray(graphItem.attributes.reward_keys) || graphItem.attributes.reward_keys.length === 0) {
      graphItem.attributes.reward_keys = [{ unlock_keys_used: 0, static_key_max_count: 14, static_key_initial_count: 14 }];
    }
    if (!Array.isArray(graphItem.attributes.reward_nodes_claimed)) {
      graphItem.attributes.reward_nodes_claimed = [];
    }

    graphItem.attributes.reward_keys[0].unlock_keys_used =
      (graphItem.attributes.reward_keys[0].unlock_keys_used || 0) + 1;
    if (!graphItem.attributes.reward_nodes_claimed.includes(body.nodeId)) {
      graphItem.attributes.reward_nodes_claimed.push(body.nodeId);
    }

    profileChanges.push({
      changeType: "itemAttrChanged",
      itemId: graphKey,
      attributeName: "reward_keys",
      attributeValue: graphItem.attributes.reward_keys,
    });
    profileChanges.push({
      changeType: "itemAttrChanged",
      itemId: graphKey,
      attributeName: "reward_nodes_claimed",
      attributeValue: graphItem.attributes.reward_nodes_claimed,
    });

    // Check key token in profile to decrement quantity
    const tokenKeyName = seasonKey === "Season19" ? "S19_GIFT_KEY" : (seasonKey === "Season23" ? "S23_GIFT_KEY" : (seasonKey === "Season33" ? "S33_GIFT_KEY" : "S11_GIFT_KEY"));
    if (profile.items[tokenKeyName] && profile.items[tokenKeyName].quantity > 0) {
      profile.items[tokenKeyName].quantity = Math.max(0, profile.items[tokenKeyName].quantity - 1);
      profileChanges.push({
        changeType: "itemQuantityChanged",
        itemId: tokenKeyName,
        quantity: profile.items[tokenKeyName].quantity,
      });
    }

    // Check common_core profile
    const commonCorePath = path.join(accountProfilesDir, "profile_common_core.json");
    let commonCore: any = null;
    let commonCoreModified = false;
    try {
      if (fs.existsSync(commonCorePath)) {
        commonCore = JSON.parse(fs.readFileSync(commonCorePath, "utf-8"));
      }
    } catch {}

    const giftId = uuidv4();
    const lootList: any[] = [];
    const commonCoreChanges: any[] = [];

    for (const reward of nodeRewards) {
      const rewardLower = reward.toLowerCase();
      const isCommonCore = rewardLower.startsWith("homebasebannericon:") || rewardLower.startsWith("token:");

      if (isCommonCore && commonCore) {
        let foundId = "";
        for (const key of Object.keys(commonCore.items || {})) {
          if (commonCore.items[key]?.templateId?.toLowerCase() === rewardLower) {
            foundId = key;
            break;
          }
        }
        if (foundId) {
          commonCore.items[foundId].attributes = commonCore.items[foundId].attributes || {};
          commonCore.items[foundId].attributes.item_seen = false;
          commonCoreChanges.push({
            changeType: "itemAttrChanged",
            itemId: foundId,
            attributeName: "item_seen",
            attributeValue: false,
          });
        } else {
          foundId = uuidv4();
          commonCore.items[foundId] = {
            templateId: reward,
            attributes: {
              max_level_bonus: 0,
              level: 1,
              item_seen: false,
              xp: 0,
              variants: [],
              favorite: false,
              earned_in_game: true,
            },
            quantity: 1,
          };
          commonCoreChanges.push({
            changeType: "itemAdded",
            itemId: foundId,
            item: commonCore.items[foundId],
          });
        }
        commonCoreModified = true;
        lootList.push({
          itemType: reward,
          itemGuid: foundId,
          itemProfile: "common_core",
          attributes: { creation_time: new Date().toISOString() },
          quantity: 1,
        });
      } else {
        let foundId = "";
        for (const key of Object.keys(profile.items || {})) {
          if (profile.items[key]?.templateId?.toLowerCase() === rewardLower) {
            foundId = key;
            break;
          }
        }
        if (foundId) {
          profile.items[foundId].attributes = profile.items[foundId].attributes || {};
          profile.items[foundId].attributes.item_seen = false;
          profileChanges.push({
            changeType: "itemAttrChanged",
            itemId: foundId,
            attributeName: "item_seen",
            attributeValue: false,
          });
        } else {
          foundId = uuidv4();
          profile.items[foundId] = {
            templateId: reward,
            attributes: {
              max_level_bonus: 0,
              level: 1,
              item_seen: false,
              xp: 0,
              variants: [],
              favorite: false,
              earned_in_game: true,
            },
            quantity: 1,
          };
          profileChanges.push({
            changeType: "itemAdded",
            itemId: foundId,
            item: profile.items[foundId],
          });
        }
        lootList.push({
          itemType: reward,
          itemGuid: foundId,
          itemProfile: "athena",
          attributes: { creation_time: new Date().toISOString() },
          quantity: 1,
        });
      }
    }

    // Add winterfest giftbox item to profile
    profile.items[giftId] = {
      templateId: "GiftBox:gb_winterfestreward",
      attributes: {
        max_level_bonus: 0,
        fromAccountId: "",
        lootList: lootList,
        level: 1,
        item_seen: false,
        xp: 0,
        giftedOn: new Date().toISOString(),
        params: { SubGame: "Athena", winterfestGift: "true" },
        favorite: false,
      },
      quantity: 1,
    };

    profileChanges.push({
      changeType: "itemAdded",
      itemId: giftId,
      item: profile.items[giftId],
    });

    profile.rvn = (profile.rvn || 0) + 1;
    profile.commandRevision = (profile.commandRevision || 0) + 1;

    if (commonCoreModified && commonCore) {
      commonCore.rvn = (commonCore.rvn || 0) + 1;
      commonCore.commandRevision = (commonCore.commandRevision || 0) + 1;
      fs.writeFileSync(commonCorePath, JSON.stringify(commonCore, null, 2));

      MultiUpdate.push({
        profileRevision: commonCore.rvn || 0,
        profileId: "common_core",
        profileChangesBaseRevision: (commonCore.rvn || 1) - 1,
        profileChanges: commonCoreChanges,
        profileCommandRevision: commonCore.commandRevision || 0,
      });
    }

    return true;
  }
}

export default WinterfestService;
