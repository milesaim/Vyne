import fs from "node:fs";
import path from "node:path";
import { v4 as uuidv4 } from "uuid";
import BattlePassService from "./battlepass-service";
import { ShopGenerator } from "../shop/shop-generator";
import ConfigLoader from "../../../infrastructure/config/config-loader";

const bpService = BattlePassService.getInstance();
const shopGenerator = new ShopGenerator();

export class BattlePassMcpHandler {
  /**
   * Handle PurchaseCatalogEntry for Battle Pass and Tiers
   */
  public static async handlePurchaseCatalogEntry(params: {
    c: any;
    accountId: string;
    query: any;
    body: any;
    profile: any;
    profileChanges: any[];
    MultiUpdate: any[];
    Notifications: any[];
    accountProfilesDir: string;
    ver: any;
  }): Promise<{ handled: boolean; response?: any }> {
    const {
      c,
      accountId,
      query,
      body,
      profile,
      profileChanges,
      MultiUpdate,
      Notifications,
      accountProfilesDir,
      ver,
    } = params;

    const offerId = body.offerId;
    const playerSeason = ver.season || 2;
    const bpData = bpService.getBattlePassData(playerSeason);

    if (!bpData) {
      return { handled: false };
    }

    const isBattlePass =
      offerId === bpData.battlePassOfferId ||
      offerId === bpData.battleBundleOfferId;
    const isTier = offerId === bpData.tierOfferId;

    if (!isBattlePass && !isTier) {
      return { handled: false };
    }

    // Load athena and common_core profiles
    const athenaPath = path.join(accountProfilesDir, "profile_athena.json");
    const commonCorePath = path.join(accountProfilesDir, "profile_common_core.json");
    const profile0Path = path.join(accountProfilesDir, "profile_profile0.json");

    const athena = fs.existsSync(athenaPath)
      ? JSON.parse(fs.readFileSync(athenaPath, "utf8"))
      : bpService.getAccountProfile(accountId, "athena");
    const commonCore = fs.existsSync(commonCorePath)
      ? JSON.parse(fs.readFileSync(commonCorePath, "utf8"))
      : bpService.getAccountProfile(accountId, "common_core");
    const profile0 = fs.existsSync(profile0Path)
      ? JSON.parse(fs.readFileSync(profile0Path, "utf8"))
      : bpService.getAccountProfile(accountId, "profile0");

    if (!athena.stats) athena.stats = {};
    if (!athena.stats.attributes) athena.stats.attributes = {};
    if (!athena.items) athena.items = {};
    if (!commonCore.items) commonCore.items = {};
    if (!commonCore.stats) commonCore.stats = {};
    if (!commonCore.stats.attributes) commonCore.stats.attributes = {};

    // Find the offer details for price
    let findOffer = bpService.findOffer(offerId, playerSeason);
    let unitPrice = isTier ? 150 : 950;
    if (offerId === bpData.battleBundleOfferId) {
      unitPrice = 2800;
    }
    if (findOffer?.offerId?.prices?.[0]?.finalPrice) {
      unitPrice = findOffer.offerId.prices[0].finalPrice;
    }

    const purchaseQuantity = Math.max(1, body.purchaseQuantity || 1);
    const totalPrice = isTier ? unitPrice * purchaseQuantity : unitPrice;

    // Currency deduction from common_core (V-Bucks)
    let paid = false;
    const commonCoreChanges: any[] = [];
    const targetPlatform =
      commonCore.stats.attributes.current_mtx_platform?.toLowerCase() || "epic";

    for (const key in commonCore.items) {
      const item = commonCore.items[key];
      if (
        item &&
        item.templateId &&
        item.templateId.toLowerCase().startsWith("currency:mtx")
      ) {
        const platform = (item.attributes?.platform || "").toLowerCase();
        if (platform === targetPlatform || platform === "shared") {
          const currentQty = item.quantity || 0;
          if (currentQty < totalPrice) {
            return {
              handled: true,
              response: c.json(
                {
                  errorCode: "errors.com.epicgames.currency.mtx.insufficient",
                  errorMessage: `You cannot afford this item (${totalPrice}), you only have ${currentQty}.`,
                  numericErrorCode: 1040,
                  originatingService: "Fortnite",
                  intent: "prod",
                },
                400
              ),
            };
          }

          item.quantity -= totalPrice;
          if (profile0.items && profile0.items[key]) {
            profile0.items[key].quantity = item.quantity;
          }

          commonCoreChanges.push({
            changeType: "itemQuantityChanged",
            itemId: key,
            quantity: item.quantity,
          });

          paid = true;
          break;
        }
      }
    }

    if (!paid && totalPrice > 0) {
      return {
        handled: true,
        response: c.json(
          {
            errorCode: "errors.com.epicgames.currency.mtx.insufficient",
            errorMessage: `You cannot afford this item (${totalPrice}).`,
            numericErrorCode: 1040,
            originatingService: "Fortnite",
            intent: "prod",
          },
          400
        ),
      };
    }

    // Set up MultiUpdate entry for athena
    let athenaChanges: any[] = [];
    let athenaMultiIndex = MultiUpdate.findIndex(
      (m: any) => m.profileId === "athena"
    );
    if (athenaMultiIndex === -1) {
      MultiUpdate.push({
        profileRevision: athena.rvn || 0,
        profileId: "athena",
        profileChangesBaseRevision: athena.rvn || 0,
        profileChanges: [],
        profileCommandRevision: athena.commandRevision || 0,
      });
      athenaMultiIndex = MultiUpdate.length - 1;
    }
    athenaChanges = MultiUpdate[athenaMultiIndex].profileChanges;

    if (isBattlePass) {
      // Check if already purchased
      if (athena.stats.attributes.book_purchased) {
        return {
          handled: true,
          response: c.json(
            {
              errorCode:
                "errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed",
              errorMessage: "You already own the Battle Pass.",
              numericErrorCode: 28004,
              originatingService: "Fortnite",
              intent: "prod",
            },
            400
          ),
        };
      }

      athena.stats.attributes.book_purchased = true;
      athenaChanges.push({
        changeType: "statModified",
        name: "book_purchased",
        value: true,
      });

      // Grant the NoBattleBundleOption Token to common_core
      const tokenKey = `Token:Athena_S${playerSeason}_NoBattleBundleOption_Token`;
      const tokenData = {
        templateId: `Token:athena_s${playerSeason}_nobattlebundleoption_token`,
        attributes: {
          max_level_bonus: 0,
          level: 1,
          item_seen: true,
          xp: 0,
          favorite: false,
        },
        quantity: 1,
      };
      commonCore.items[tokenKey] = tokenData;
      commonCoreChanges.push({
        changeType: "itemAdded",
        itemId: tokenKey,
        item: tokenData,
      });

      // If Battle Bundle, add 25 tiers
      let currentLevel = athena.stats.attributes.book_level || 1;
      if (currentLevel < 1) currentLevel = 1;
      if (offerId === bpData.battleBundleOfferId) {
        currentLevel = Math.min(100, currentLevel + 25);
        athena.stats.attributes.book_level = currentLevel;
        athenaChanges.push({
          changeType: "statModified",
          name: "book_level",
          value: currentLevel,
        });
      }

      // Grant all tier rewards up to currentLevel
      const lootList = bpService.grantTierRewards({
        athena,
        commonCore,
        profile0,
        battlePass: bpData,
        startTier: 0,
        endTier: currentLevel,
        isPaid: true,
        athenaChanges,
        commonCoreChanges,
      });

      // Create GiftBox in common_core
      const giftBoxId = uuidv4();
      const giftBoxTemplate =
        playerSeason <= 4
          ? "GiftBox:gb_battlepass"
          : "GiftBox:gb_battlepasspurchased";
      const giftBoxItem = {
        templateId: giftBoxTemplate,
        attributes: {
          max_level_bonus: 0,
          fromAccountId: "",
          lootList: lootList,
          giftedOn: new Date().toISOString(),
        },
        quantity: 1,
      };
      commonCore.items[giftBoxId] = giftBoxItem;
      commonCoreChanges.push({
        changeType: "itemAdded",
        itemId: giftBoxId,
        item: giftBoxItem,
      });

      Notifications.push({
        type: "CatalogPurchase",
        primary: true,
        lootResult: {
          items: lootList.map((l) => ({
            itemType: l.itemType,
            itemGuid: l.itemGuid,
            itemProfile: l.itemType.toLowerCase().startsWith("athena")
              ? "athena"
              : "common_core",
            quantity: l.quantity,
          })),
        },
      });
    } else if (isTier) {
      // Purchase Battle Pass Tiers
      let startingTier = athena.stats.attributes.book_level || 1;
      if (startingTier < 1) startingTier = 1;
      let endingTier = Math.min(100, startingTier + purchaseQuantity);

      athena.stats.attributes.book_level = endingTier;
      athenaChanges.push({
        changeType: "statModified",
        name: "book_level",
        value: endingTier,
      });

      const isPaid = !!athena.stats.attributes.book_purchased;
      const lootList = bpService.grantTierRewards({
        athena,
        commonCore,
        profile0,
        battlePass: bpData,
        startTier: startingTier - 1,
        endTier: endingTier,
        isPaid,
        athenaChanges,
        commonCoreChanges,
      });

      const giftBoxId = uuidv4();
      const giftBoxItem = {
        templateId: "GiftBox:gb_battlepass",
        attributes: {
          max_level_bonus: 0,
          fromAccountId: "",
          lootList: lootList,
          giftedOn: new Date().toISOString(),
        },
        quantity: 1,
      };
      commonCore.items[giftBoxId] = giftBoxItem;
      commonCoreChanges.push({
        changeType: "itemAdded",
        itemId: giftBoxId,
        item: giftBoxItem,
      });

      Notifications.push({
        type: "CatalogPurchase",
        primary: true,
        lootResult: {
          items: lootList.map((l) => ({
            itemType: l.itemType,
            itemGuid: l.itemGuid,
            itemProfile: l.itemType.toLowerCase().startsWith("athena")
              ? "athena"
              : "common_core",
            quantity: l.quantity,
          })),
        },
      });
    }

    // Save modified athena profile
    athena.rvn = (athena.rvn || 0) + 1;
    athena.commandRevision = (athena.commandRevision || 0) + 1;
    athena.updated = new Date().toISOString();
    MultiUpdate[athenaMultiIndex].profileRevision = athena.rvn;
    MultiUpdate[athenaMultiIndex].profileCommandRevision = athena.commandRevision;
    fs.writeFileSync(athenaPath, JSON.stringify(athena, null, 2));

    // Save common_core & profile0
    commonCore.rvn = (commonCore.rvn || 0) + 1;
    commonCore.commandRevision = (commonCore.commandRevision || 0) + 1;
    commonCore.updated = new Date().toISOString();
    fs.writeFileSync(commonCorePath, JSON.stringify(commonCore, null, 2));

    if (fs.existsSync(profile0Path)) {
      fs.writeFileSync(profile0Path, JSON.stringify(profile0, null, 2));
    }

    // If query profile is common_core, apply commonCoreChanges to profileChanges
    if (query.profileId === "common_core") {
      profileChanges.push(...commonCoreChanges);
    } else if (query.profileId === "athena") {
      profileChanges.push(...athenaChanges);
    }

    return { handled: true };
  }

  /**
   * Handle GiftCatalogEntry for Battle Pass and shop items
   */
  public static async handleGiftCatalogEntry(params: {
    c: any;
    accountId: string;
    query: any;
    body: any;
    profile: any;
    profileChanges: any[];
    MultiUpdate: any[];
    Notifications: any[];
    accountProfilesDir: string;
    ver: any;
  }): Promise<{ response: any }> {
    const {
      c,
      accountId,
      query,
      body,
      profile,
      profileChanges,
      MultiUpdate,
      Notifications,
      accountProfilesDir,
      ver,
    } = params;

    const {
      offerId,
      receiverAccountIds,
      giftWrapTemplateId,
      personalMessage,
    } = body;

    if (!offerId || !Array.isArray(receiverAccountIds) || receiverAccountIds.length === 0) {
      return {
        response: c.json(
          {
            errorCode: "errors.com.epicgames.validation.validation_failed",
            errorMessage: "Validation Failed: offerId and receiverAccountIds required.",
            numericErrorCode: 1040,
            originatingService: "Fortnite",
            intent: "prod",
          },
          400
        ),
      };
    }

    const playerSeason = ver.season || 2;
    const bpData = bpService.getBattlePassData(playerSeason);

    // Find offer
    let findOffer = bpService.findOffer(offerId, playerSeason);
    if (!findOffer) {
      const currentShop = shopGenerator.generateShop();
      for (const sf of currentShop.storefronts || []) {
        const entry = sf.catalogEntries?.find((e: any) => e.offerId === offerId);
        if (entry) {
          findOffer = { name: sf.name, offerId: entry, season: playerSeason };
          break;
        }
      }
    }
    let isBPOffer = false;
    let isBundle = false;

    if (bpData) {
      if (offerId === bpData.battlePassOfferId) {
        isBPOffer = true;
      } else if (offerId === bpData.battleBundleOfferId) {
        isBPOffer = true;
        isBundle = true;
      }
    }

    let unitPrice = 950;
    if (isBundle) unitPrice = 2800;
    if (findOffer?.offerId?.prices?.[0]?.finalPrice) {
      unitPrice = findOffer.offerId.prices[0].finalPrice;
    }

    const totalPrice = unitPrice * receiverAccountIds.length;

    // Deduct V-Bucks from sender's common_core
    const commonCorePath = path.join(accountProfilesDir, "profile_common_core.json");
    const profile0Path = path.join(accountProfilesDir, "profile_profile0.json");

    const senderCommonCore = fs.existsSync(commonCorePath)
      ? JSON.parse(fs.readFileSync(commonCorePath, "utf8"))
      : profile;
    const senderProfile0 = fs.existsSync(profile0Path)
      ? JSON.parse(fs.readFileSync(profile0Path, "utf8"))
      : null;

    let paid = false;
    const targetPlatform =
      senderCommonCore.stats?.attributes?.current_mtx_platform?.toLowerCase() ||
      "epic";

    for (const key in senderCommonCore.items) {
      const item = senderCommonCore.items[key];
      if (
        item &&
        item.templateId &&
        item.templateId.toLowerCase().startsWith("currency:mtx")
      ) {
        const platform = (item.attributes?.platform || "").toLowerCase();
        if (platform === targetPlatform || platform === "shared") {
          const currentQty = item.quantity || 0;
          if (currentQty < totalPrice) {
            return {
              response: c.json(
                {
                  errorCode: "errors.com.epicgames.currency.mtx.insufficient",
                  errorMessage: `You cannot afford this gift (${totalPrice}), you only have ${currentQty}.`,
                  numericErrorCode: 1040,
                  originatingService: "Fortnite",
                  intent: "prod",
                },
                400
              ),
            };
          }

          item.quantity -= totalPrice;
          if (senderProfile0 && senderProfile0.items && senderProfile0.items[key]) {
            senderProfile0.items[key].quantity = item.quantity;
          }

          profileChanges.push({
            changeType: "itemQuantityChanged",
            itemId: key,
            quantity: item.quantity,
          });

          paid = true;
          break;
        }
      }
    }

    if (!paid && totalPrice > 0) {
      return {
        response: c.json(
          {
            errorCode: "errors.com.epicgames.currency.mtx.insufficient",
            errorMessage: `You cannot afford this gift (${totalPrice}).`,
            numericErrorCode: 1040,
            originatingService: "Fortnite",
            intent: "prod",
          },
          400
        ),
      };
    }

    // Save sender common_core
    senderCommonCore.rvn = (senderCommonCore.rvn || 0) + 1;
    senderCommonCore.commandRevision = (senderCommonCore.commandRevision || 0) + 1;
    senderCommonCore.updated = new Date().toISOString();
    fs.writeFileSync(commonCorePath, JSON.stringify(senderCommonCore, null, 2));
    if (senderProfile0 && fs.existsSync(profile0Path)) {
      fs.writeFileSync(profile0Path, JSON.stringify(senderProfile0, null, 2));
    }

    // Process each recipient
    for (const receiverId of receiverAccountIds) {
      try {
        const rAthena = bpService.getAccountProfile(receiverId, "athena");
        const rCommonCore = bpService.getAccountProfile(receiverId, "common_core");
        const rProfile0 = bpService.getAccountProfile(receiverId, "profile0");

        if (
          rCommonCore.stats?.attributes?.allowed_to_receive_gifts === false
        ) {
          continue; // Skip if receiver disabled gifts
        }

        if (isBPOffer && bpData) {
          if (rAthena.stats?.attributes?.book_purchased) {
            continue; // Skip if receiver already has BP
          }

          rAthena.stats.attributes.book_purchased = true;

          // Token in common_core
          const tokenKey = `Token:Athena_S${playerSeason}_NoBattleBundleOption_Token`;
          rCommonCore.items[tokenKey] = {
            templateId: `Token:athena_s${playerSeason}_nobattlebundleoption_token`,
            attributes: {
              max_level_bonus: 0,
              level: 1,
              item_seen: true,
              xp: 0,
              favorite: false,
            },
            quantity: 1,
          };

          // If battle bundle, +25 tiers
          let rLevel = rAthena.stats.attributes.book_level || 1;
          if (isBundle) {
            rLevel = Math.min(100, rLevel + 25);
            rAthena.stats.attributes.book_level = rLevel;
          }

          // Grant tier rewards up to rLevel
          const dummyAthenaChanges: any[] = [];
          const dummyCommonCoreChanges: any[] = [];
          const lootList = bpService.grantTierRewards({
            athena: rAthena,
            commonCore: rCommonCore,
            profile0: rProfile0,
            battlePass: bpData,
            startTier: 0,
            endTier: rLevel,
            isPaid: true,
            athenaChanges: dummyAthenaChanges,
            commonCoreChanges: dummyCommonCoreChanges,
          });

          // Add GiftBox to receiver
          const giftBoxId = uuidv4();
          rCommonCore.items[giftBoxId] = {
            templateId: "GiftBox:gb_battlepasspurchased",
            attributes: {
              fromAccountId: accountId,
              lootList: lootList,
              params: {
                userMessage: personalMessage || "",
              },
              level: 1,
              giftedOn: new Date().toISOString(),
            },
            quantity: 1,
          };
        } else if (findOffer?.offerId?.itemGrants) {
          // Standard shop item gift
          const lootList: any[] = [];
          for (const grant of findOffer.offerId.itemGrants) {
            const newItemId = uuidv4();
            rAthena.items[newItemId] = {
              templateId: grant.templateId,
              attributes: {
                max_level_bonus: 0,
                level: 1,
                item_seen: false,
                xp: 0,
                variants: [],
                favorite: false,
              },
              quantity: 1,
            };
            lootList.push({
              itemType: grant.templateId,
              itemGuid: newItemId,
              quantity: 1,
            });
          }

          const giftBoxId = uuidv4();
          rCommonCore.items[giftBoxId] = {
            templateId: giftWrapTemplateId || "GiftBox:gb_default",
            attributes: {
              fromAccountId: accountId,
              lootList: lootList,
              params: {
                userMessage: personalMessage || "",
              },
              level: 1,
              giftedOn: new Date().toISOString(),
            },
            quantity: 1,
          };
        }

        // Save receiver profiles
        rAthena.rvn = (rAthena.rvn || 0) + 1;
        rAthena.commandRevision = (rAthena.commandRevision || 0) + 1;
        rCommonCore.rvn = (rCommonCore.rvn || 0) + 1;
        rCommonCore.commandRevision = (rCommonCore.commandRevision || 0) + 1;

        bpService.saveAccountProfile(receiverId, "athena", rAthena);
        bpService.saveAccountProfile(receiverId, "common_core", rCommonCore);
        bpService.saveAccountProfile(receiverId, "profile0", rProfile0);
      } catch (err) {
        console.error(`Failed to grant gift to receiver ${receiverId}:`, err);
      }
    }

    profile.rvn = (profile.rvn || 0) + 1;
    profile.commandRevision = (profile.commandRevision || 0) + 1;

    return {
      response: c.json({
        profileRevision: profile.rvn || 0,
        profileId: query.profileId,
        profileChangesBaseRevision: profile.rvn - 1,
        profileChanges: profileChanges,
        notifications: Notifications,
        profileCommandRevision: profile.commandRevision || 0,
        serverTime: new Date().toISOString(),
        multiUpdate: MultiUpdate,
        responseVersion: 1,
      }),
    };
  }

  /**
   * Handle ClientQuestLogin: load Daily and Season challenges into Athena profile
   */
  public static handleClientQuestLogin(params: {
    profile: any;
    profileId: string;
    profileChanges: any[];
    ver: any;
  }) {
    const { profile, profileId, profileChanges, ver } = params;

    if (profileId !== "athena") return;

    const season = ver.season || 2;
    const seasonPrefix = season < 10 ? `0${season}` : `${season}`;

    // Ensure season_num is current
    profile.stats.attributes.season_num = season;
    if (typeof profile.stats.attributes.book_level !== "number" || profile.stats.attributes.book_level <= 0) {
      profile.stats.attributes.book_level = 1;
    }
    if (typeof profile.stats.attributes.book_xp !== "number" || profile.stats.attributes.book_xp < 0) {
      profile.stats.attributes.book_xp = 0;
    }
    if (typeof profile.stats.attributes.level !== "number" || profile.stats.attributes.level <= 0) {
      profile.stats.attributes.level = 1;
    }
    if (typeof profile.stats.attributes.xp !== "number" || profile.stats.attributes.xp < 0) {
      profile.stats.attributes.xp = 0;
    }
    if (typeof profile.stats.attributes.book_purchased !== "boolean") {
      profile.stats.attributes.book_purchased = false;
    }

    if (!profile.stats.attributes.quest_manager) {
      profile.stats.attributes.quest_manager = {
        dailyLoginInterval: new Date().toISOString(),
        dailyQuestRerolls: 1,
      };
    }

    const questsData = bpService.getQuestsData();
    const today = new Date().toISOString().split("T")[0];
    const lastLogin = (profile.stats.attributes.quest_manager.dailyLoginInterval || "").split("T")[0];

    // Clean up old season quests
    for (const key in profile.items) {
      if (
        key.startsWith("QS") &&
        Number.isInteger(Number(key[2])) &&
        Number.isInteger(Number(key[3])) &&
        key[4] === "-"
      ) {
        if (!key.startsWith(`QS${seasonPrefix}-`)) {
          delete profile.items[key];
          profileChanges.push({
            changeType: "itemRemoved",
            itemId: key,
          });
        }
      }
    }

    // Daily Quests
    let dailyQuestCount = 0;
    for (const key in profile.items) {
      if (profile.items[key]?.templateId?.toLowerCase().startsWith("quest:athenadaily")) {
        dailyQuestCount++;
      }
    }

    if (dailyQuestCount < 3 && questsData?.Daily && lastLogin !== today) {
      profile.stats.attributes.quest_manager.dailyLoginInterval = new Date().toISOString();
      if ((profile.stats.attributes.quest_manager.dailyQuestRerolls || 0) <= 0) {
        profile.stats.attributes.quest_manager.dailyQuestRerolls = 1;
      }

      const availableDaily = questsData.Daily as any[];
      const selectedQuests: any[] = [];
      const usedIndices = new Set<number>();

      while (selectedQuests.length + dailyQuestCount < 3 && usedIndices.size < availableDaily.length) {
        const randIdx = Math.floor(Math.random() * availableDaily.length);
        if (usedIndices.has(randIdx)) continue;
        usedIndices.add(randIdx);

        const q = availableDaily[randIdx];
        const alreadyHas = Object.values(profile.items).some(
          (item: any) => item?.templateId?.toLowerCase() === q.templateId?.toLowerCase()
        );
        if (!alreadyHas) {
          selectedQuests.push(q);
        }
      }

      for (const quest of selectedQuests) {
        const questId = uuidv4();
        const questItem: any = {
          templateId: quest.templateId,
          attributes: {
            creation_time: new Date().toISOString(),
            level: -1,
            item_seen: false,
            sent_new_notification: false,
            xp_reward_scalar: 1,
            quest_state: "Active",
            last_state_change_time: new Date().toISOString(),
            max_level_bonus: 0,
            xp: 0,
            favorite: false,
          },
          quantity: 1,
        };

        if (Array.isArray(quest.objectives)) {
          for (const obj of quest.objectives) {
            questItem.attributes[`completion_${obj.toLowerCase()}`] = 0;
          }
        }

        profile.items[questId] = questItem;
        profileChanges.push({
          changeType: "itemAdded",
          itemId: questId,
          item: questItem,
        });
      }
    }

    // Seasonal Challenge Bundles and Quests
    const seasonKey = `Season${seasonPrefix}`;
    const seasonQuests = questsData?.[seasonKey];

    const bCompleted =
      ConfigLoader.get("Challenges", "bCompletedSeasonalQuests") === "true" ||
      ConfigLoader.get("Challenges", "bCompletedSeasonalQuests") === true;

    if (seasonQuests) {
      // 1. ChallengeBundleSchedules
      if (seasonQuests.ChallengeBundleSchedules) {
        for (const scheduleId in seasonQuests.ChallengeBundleSchedules) {
          const schedule = seasonQuests.ChallengeBundleSchedules[scheduleId];
          if (!profile.items[scheduleId]) {
            profile.items[scheduleId] = {
              templateId: schedule.templateId,
              attributes: {
                unlock_epoch: new Date().toISOString(),
                max_level_bonus: 0,
                level: 1,
                item_seen: true,
                xp: 0,
                favorite: false,
                granted_bundles: schedule.granted_bundles,
              },
              quantity: 1,
            };
            profileChanges.push({
              changeType: "itemAdded",
              itemId: scheduleId,
              item: profile.items[scheduleId],
            });
          }
        }
      }

      // 2. ChallengeBundles
      if (seasonQuests.ChallengeBundles) {
        for (const bundleId in seasonQuests.ChallengeBundles) {
          const bundle = seasonQuests.ChallengeBundles[bundleId];
          const totalQuests = (bundle.grantedquestinstanceids || []).length;
          if (!profile.items[bundleId]) {
            profile.items[bundleId] = {
              templateId: bundle.templateId,
              attributes: {
                has_unlock_by_completion: bCompleted,
                num_quests_completed: bCompleted ? totalQuests : 0,
                level: 0,
                grantedquestinstanceids: bundle.grantedquestinstanceids || [],
                item_seen: true,
                max_allowed_bundle_level: 0,
                num_granted_bundle_quests: totalQuests,
                max_level_bonus: 0,
                challenge_bundle_schedule_id: bundle.challenge_bundle_schedule_id || "",
                num_progress_quests_completed: bCompleted ? totalQuests : 0,
                xp: 0,
                favorite: false,
              },
              quantity: 1,
            };
            profileChanges.push({
              changeType: "itemAdded",
              itemId: bundleId,
              item: profile.items[bundleId],
            });
          }
        }
      }

      // 3. Quests
      if (seasonQuests.Quests) {
        for (const qId in seasonQuests.Quests) {
          const quest = seasonQuests.Quests[qId];
          if (!profile.items[qId]) {
            const questItem: any = {
              templateId: quest.templateId,
              attributes: {
                creation_time: new Date().toISOString(),
                level: -1,
                item_seen: true,
                sent_new_notification: true,
                challenge_bundle_id: quest.challenge_bundle_id || "",
                xp_reward_scalar: 1,
                quest_state: bCompleted ? "Claimed" : "Active",
                last_state_change_time: new Date().toISOString(),
                max_level_bonus: 0,
                xp: 0,
                favorite: false,
              },
              quantity: 1,
            };

            if (quest.objectives) {
              for (const objKey in quest.objectives) {
                const targetCount = bCompleted ? (Number(quest.objectives[objKey]) || 1) : 0;
                questItem.attributes[`completion_${objKey.toLowerCase()}`] = targetCount;
              }
            }

            profile.items[qId] = questItem;
            profileChanges.push({
              changeType: "itemAdded",
              itemId: qId,
              item: questItem,
            });
          }
        }
      }
    }
  }

  /**
   * Handle UpdateQuestClientObjectives: advance quest progress & grant XP when completed
   */
  public static handleUpdateQuestClientObjectives(params: {
    profile: any;
    body: any;
    profileChanges: any[];
    ver: any;
  }) {
    const { profile, body, profileChanges, ver } = params;

    if (!body.advance || !Array.isArray(body.advance)) return;

    for (const adv of body.advance) {
      if (!adv.statName) continue;
      const targetStat = `completion_${adv.statName.toLowerCase()}`;
      const count = adv.count || 0;

      for (const itemId in profile.items) {
        const item = profile.items[itemId];
        if (
          item &&
          item.templateId &&
          item.templateId.toLowerCase().startsWith("quest:") &&
          item.attributes
        ) {
          let matchedAttrKey: string | null = null;
          for (const attr in item.attributes) {
            if (attr.toLowerCase() === targetStat) {
              matchedAttrKey = attr;
              break;
            }
          }

          if (matchedAttrKey) {
            item.attributes[matchedAttrKey] = count;
            profileChanges.push({
              changeType: "itemAttrChanged",
              itemId: itemId,
              attributeName: matchedAttrKey,
              attributeValue: count,
            });

            // Check if all objectives are completed
            let isComplete = true;
            for (const attrKey in item.attributes) {
              if (attrKey.startsWith("completion_") && item.attributes[attrKey] === 0) {
                isComplete = false;
                break;
              }
            }

            if (isComplete && item.attributes.quest_state !== "Claimed") {
              item.attributes.quest_state = "Claimed";
              profileChanges.push({
                changeType: "itemAttrChanged",
                itemId: itemId,
                attributeName: "quest_state",
                attributeValue: "Claimed",
              });

              // Grant quest completion XP
              const questXp = 500;
              profile.stats.attributes.book_xp =
                (profile.stats.attributes.book_xp || 0) + questXp;
              profile.stats.attributes.xp =
                (profile.stats.attributes.xp || 0) + questXp;

              profileChanges.push(
                {
                  changeType: "statModified",
                  name: "book_xp",
                  value: profile.stats.attributes.book_xp,
                },
                {
                  changeType: "statModified",
                  name: "xp",
                  value: profile.stats.attributes.xp,
                }
              );

              // Update parent Challenge Bundle if part of weekly missions
              for (const bId in profile.items) {
                const b = profile.items[bId];
                if (
                  b &&
                  b.templateId &&
                  b.templateId.toLowerCase().startsWith("challengebundle:") &&
                  b.attributes
                ) {
                  const isParentBundle =
                    (Array.isArray(b.attributes.grantedquestinstanceids) &&
                      b.attributes.grantedquestinstanceids.includes(itemId)) ||
                    item.attributes.challenge_bundle_id === bId;

                  if (isParentBundle) {
                    b.attributes.num_quests_completed =
                      (b.attributes.num_quests_completed || 0) + 1;
                    b.attributes.num_progress_quests_completed =
                      (b.attributes.num_progress_quests_completed || 0) + 1;

                    profileChanges.push({
                      changeType: "itemAttrChanged",
                      itemId: bId,
                      attributeName: "num_quests_completed",
                      attributeValue: b.attributes.num_quests_completed,
                    });
                    profileChanges.push({
                      changeType: "itemAttrChanged",
                      itemId: bId,
                      attributeName: "num_progress_quests_completed",
                      attributeValue: b.attributes.num_progress_quests_completed,
                    });

                    if (
                      b.attributes.num_quests_completed >=
                      (b.attributes.num_granted_bundle_quests || 0)
                    ) {
                      b.attributes.has_unlock_by_completion = true;
                      profileChanges.push({
                        changeType: "itemAttrChanged",
                        itemId: bId,
                        attributeName: "has_unlock_by_completion",
                        attributeValue: true,
                      });
                    }
                  }
                }
              }

              // Level up check
              const xpPerLevel = 10000;
              const newLevel = Math.min(
                100,
                1 + Math.floor(profile.stats.attributes.book_xp / xpPerLevel)
              );
              if (newLevel > (profile.stats.attributes.book_level || 1)) {
                profile.stats.attributes.book_level = newLevel;
                profileChanges.push({
                  changeType: "statModified",
                  name: "book_level",
                  value: newLevel,
                });
              }
            }
          }
        }
      }
    }
  }

  /**
   * Handle SetPartyAssistQuest
   */
  public static handleSetPartyAssistQuest(params: {
    profile: any;
    body: any;
    profileChanges: any[];
  }) {
    const { profile, body, profileChanges } = params;
    const questToAssist =
      body.questToPinAsPartyAssist || body.questToPin || "";
    profile.stats.attributes.party_assist_quest = questToAssist;
    profileChanges.push({
      changeType: "statModified",
      name: "party_assist_quest",
      value: questToAssist,
    });
  }

  /**
   * Handle FortRerollDailyQuest
   */
  public static handleFortRerollDailyQuest(params: {
    profile: any;
    body: any;
    profileChanges: any[];
  }) {
    const { profile, body, profileChanges } = params;

    if (!profile.stats.attributes.quest_manager) {
      profile.stats.attributes.quest_manager = { dailyQuestRerolls: 1 };
    }

    if (
      body.questId &&
      (profile.stats.attributes.quest_manager.dailyQuestRerolls || 0) > 0
    ) {
      profile.stats.attributes.quest_manager.dailyQuestRerolls -= 1;
      profileChanges.push({
        changeType: "statModified",
        name: "quest_manager",
        value: profile.stats.attributes.quest_manager,
      });

      // Remove current quest
      if (profile.items[body.questId]) {
        delete profile.items[body.questId];
        profileChanges.push({
          changeType: "itemRemoved",
          itemId: body.questId,
        });
      }

      // Add a replacement daily quest
      const questsData = bpService.getQuestsData();
      if (questsData?.Daily && Array.isArray(questsData.Daily)) {
        const available = questsData.Daily.filter(
          (q: any) =>
            !Object.values(profile.items).some(
              (item: any) =>
                item?.templateId?.toLowerCase() === q.templateId?.toLowerCase()
            )
        );

        if (available.length > 0) {
          const newQuest = available[Math.floor(Math.random() * available.length)];
          const newQuestId = uuidv4();
          const questItem: any = {
            templateId: newQuest.templateId,
            attributes: {
              creation_time: new Date().toISOString(),
              level: -1,
              item_seen: false,
              sent_new_notification: false,
              xp_reward_scalar: 1,
              quest_state: "Active",
              last_state_change_time: new Date().toISOString(),
              max_level_bonus: 0,
              xp: 0,
              favorite: false,
            },
            quantity: 1,
          };

          if (Array.isArray(newQuest.objectives)) {
            for (const obj of newQuest.objectives) {
              questItem.attributes[`completion_${obj.toLowerCase()}`] = 0;
            }
          }

          profile.items[newQuestId] = questItem;
          profileChanges.push({
            changeType: "itemAdded",
            itemId: newQuestId,
            item: questItem,
          });
        }
      }
    }
  }

  /**
   * Handle RequestRestedStateIncrease
   */
  public static handleRequestRestedStateIncrease(params: {
    profile: any;
    body: any;
    profileChanges: any[];
  }) {
    const { profile, body, profileChanges } = params;
    const addXp = Number(body.restedXpGenAccumulated) || 0;

    if (addXp > 0) {
      profile.stats.attributes.book_xp =
        (profile.stats.attributes.book_xp || 0) + addXp;
      profile.stats.attributes.xp = (profile.stats.attributes.xp || 0) + addXp;

      profileChanges.push(
        {
          changeType: "statModified",
          name: "book_xp",
          value: profile.stats.attributes.book_xp,
        },
        {
          changeType: "statModified",
          name: "xp",
          value: profile.stats.attributes.xp,
        }
      );

      // Check if XP leveled up the Battle Pass
      const xpPerLevel = 10000;
      const newLevel = Math.min(
        100,
        1 + Math.floor(profile.stats.attributes.book_xp / xpPerLevel)
      );
      if (newLevel > (profile.stats.attributes.book_level || 1)) {
        profile.stats.attributes.book_level = newLevel;
        profileChanges.push({
          changeType: "statModified",
          name: "book_level",
          value: newLevel,
        });
      }
    }
  }
}

export default BattlePassMcpHandler;
