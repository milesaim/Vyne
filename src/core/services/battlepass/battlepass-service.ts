import fs from "node:fs";
import path from "node:path";
import { v4 as uuidv4 } from "uuid";

export interface BattlePassSeasonData {
  battlePassOfferId: string;
  battleBundleOfferId?: string;
  tierOfferId?: string;
  freeRewards: Record<string, number>[];
  paidRewards: Record<string, number>[];
}

export class BattlePassService {
  private static instance: BattlePassService;
  private seasonStorefronts: any[] | null = null;
  private battlePassCache: Map<number, BattlePassSeasonData> = new Map();
  private questsData: any | null = null;
  private giftReceived: Map<string, boolean> = new Map();

  private battlePassDir = path.join(__dirname, "../../../../static/BattlePass");
  private profilesDir = path.join(__dirname, "../../../../static/profiles");
  private questsPath = path.join(__dirname, "../../../../static/quests.json");
  private seasonCatalogPath = path.join(
    __dirname,
    "../../../../static/BattlePass/catalog-season-storefronts.json"
  );

  public static getInstance(): BattlePassService {
    if (!BattlePassService.instance) {
      BattlePassService.instance = new BattlePassService();
    }
    return BattlePassService.instance;
  }

  /**
   * Returns all season storefronts (BRSeasonStorefront, BRSeason2..BRSeason33)
   */
  public getSeasonStorefronts(): any[] {
    if (!this.seasonStorefronts) {
      if (fs.existsSync(this.seasonCatalogPath)) {
        try {
          this.seasonStorefronts = JSON.parse(
            fs.readFileSync(this.seasonCatalogPath, "utf8")
          );
        } catch (e) {
          console.error("Failed to parse catalog-season-storefronts.json:", e);
          this.seasonStorefronts = [];
        }
      } else {
        this.seasonStorefronts = [];
      }
    }
    return this.seasonStorefronts || [];
  }

  /**
   * Load BattlePass data for a specific season (Season2 to Season33)
   */
  public getBattlePassData(season: number): BattlePassSeasonData | null {
    if (this.battlePassCache.has(season)) {
      return this.battlePassCache.get(season)!;
    }

    const seasonFile = path.join(this.battlePassDir, `Season${season}.json`);
    if (!fs.existsSync(seasonFile)) {
      return null;
    }

    try {
      const data: BattlePassSeasonData = JSON.parse(
        fs.readFileSync(seasonFile, "utf8")
      );
      this.battlePassCache.set(season, data);
      return data;
    } catch (e) {
      console.error(`Failed to load BattlePass file for season ${season}:`, e);
      return null;
    }
  }

  /**
   * Find offer in season storefronts
   */
  public findOffer(
    offerId: string,
    season?: number
  ): { name: string; offerId: any; season: number } | null {
    const storefronts = this.getSeasonStorefronts();

    // Check season-specific storefront first if season is provided
    if (season !== undefined) {
      const targetName = `BRSeason${season}`;
      const sf = storefronts.find((s) => s.name === targetName);
      if (sf) {
        const found = sf.catalogEntries.find((e: any) => e.offerId === offerId);
        if (found) {
          return { name: sf.name, offerId: found, season };
        }
      }
    }

    // Check all storefronts
    for (const sf of storefronts) {
      const found = sf.catalogEntries.find((e: any) => e.offerId === offerId);
      if (found) {
        let detectedSeason = season || 0;
        const match = sf.name.match(/^BRSeason(\d+)$/);
        if (match) {
          detectedSeason = parseInt(match[1], 10);
        }
        return { name: sf.name, offerId: found, season: detectedSeason };
      }
    }

    return null;
  }

  /**
   * Check if offerId is a Battle Pass, Bundle or Tier offer for a season
   */
  public isBattlePassOffer(
    offerId: string,
    season: number
  ): { isBattlePass: boolean; isBundle: boolean; isTier: boolean } {
    const bp = this.getBattlePassData(season);
    if (!bp) return { isBattlePass: false, isBundle: false, isTier: false };

    return {
      isBattlePass: bp.battlePassOfferId === offerId,
      isBundle: bp.battleBundleOfferId === offerId,
      isTier: bp.tierOfferId === offerId,
    };
  }

  /**
   * Load an account's profile by ID and profile name (e.g. athena, common_core)
   */
  public getAccountProfile(accountId: string, profileId: string): any {
    const accountDir = path.join(this.profilesDir, accountId);
    if (!fs.existsSync(accountDir)) {
      fs.mkdirSync(accountDir, { recursive: true });
    }

    const profileFile = path.join(accountDir, `profile_${profileId}.json`);
    if (!fs.existsSync(profileFile)) {
      const templateFile = path.join(this.profilesDir, `profile_${profileId}.json`);
      if (fs.existsSync(templateFile)) {
        fs.copyFileSync(templateFile, profileFile);
      } else {
        fs.writeFileSync(
          profileFile,
          JSON.stringify(
            {
              rvn: 0,
              items: {},
              stats: { attributes: {} },
              commandRevision: 0,
            },
            null,
            2
          )
        );
      }
    }

    const data = JSON.parse(fs.readFileSync(profileFile, "utf8"));
    if (!data.rvn) data.rvn = 0;
    if (!data.items) data.items = {};
    if (!data.stats) data.stats = {};
    if (!data.stats.attributes) data.stats.attributes = {};
    if (!data.commandRevision) data.commandRevision = 0;
    return data;
  }

  /**
   * Save an account's profile to disk
   */
  public saveAccountProfile(accountId: string, profileId: string, data: any) {
    const accountDir = path.join(this.profilesDir, accountId);
    if (!fs.existsSync(accountDir)) {
      fs.mkdirSync(accountDir, { recursive: true });
    }
    const profileFile = path.join(accountDir, `profile_${profileId}.json`);
    fs.writeFileSync(profileFile, JSON.stringify(data, null, 2));
  }

  /**
   * Grants rewards from startTier to endTier (1 to 100)
   */
  public grantTierRewards(params: {
    athena: any;
    commonCore: any;
    profile0?: any;
    battlePass: BattlePassSeasonData;
    startTier: number; // 0-indexed start
    endTier: number;   // 1-indexed end (e.g. tier 25)
    isPaid: boolean;
    athenaChanges: any[];
    commonCoreChanges?: any[];
  }): any[] {
    const {
      athena,
      commonCore,
      profile0,
      battlePass,
      startTier,
      endTier,
      isPaid,
      athenaChanges,
      commonCoreChanges,
    } = params;

    const lootList: any[] = [];

    // Ensure stats exist
    if (typeof athena.stats.attributes.season_match_boost !== "number") {
      athena.stats.attributes.season_match_boost = 0;
    }
    if (typeof athena.stats.attributes.season_friend_match_boost !== "number") {
      athena.stats.attributes.season_friend_match_boost = 0;
    }

    const addMtxCurrency = (amount: number) => {
      let paid = false;
      const targetPlatform =
        commonCore?.stats?.attributes?.current_mtx_platform?.toLowerCase() ||
        "epic";

      if (commonCore && commonCore.items) {
        for (const key in commonCore.items) {
          const item = commonCore.items[key];
          if (
            item &&
            item.templateId &&
            item.templateId.toLowerCase().startsWith("currency:mtx")
          ) {
            const platform = (item.attributes?.platform || "").toLowerCase();
            if (platform === targetPlatform || platform === "shared") {
              item.quantity = (item.quantity || 0) + amount;
              paid = true;
              if (commonCoreChanges) {
                commonCoreChanges.push({
                  changeType: "itemQuantityChanged",
                  itemId: key,
                  quantity: item.quantity,
                });
              }
              break;
            }
          }
        }
      }

      if (profile0 && profile0.items) {
        for (const key in profile0.items) {
          const item = profile0.items[key];
          if (
            item &&
            item.templateId &&
            item.templateId.toLowerCase().startsWith("currency:mtx")
          ) {
            item.quantity = (item.quantity || 0) + amount;
            break;
          }
        }
      }
    };

    const processItemTier = (itemMap: Record<string, number>) => {
      for (const item in itemMap) {
        const itemLower = item.toLowerCase();
        const quantity = itemMap[item];

        if (itemLower === "token:athenaseasonxpboost") {
          athena.stats.attributes.season_match_boost += quantity;
          athenaChanges.push({
            changeType: "statModified",
            name: "season_match_boost",
            value: athena.stats.attributes.season_match_boost,
          });
        } else if (itemLower === "token:athenaseasonfriendxpboost") {
          athena.stats.attributes.season_friend_match_boost += quantity;
          athenaChanges.push({
            changeType: "statModified",
            name: "season_friend_match_boost",
            value: athena.stats.attributes.season_friend_match_boost,
          });
        } else if (itemLower.startsWith("currency:mtx")) {
          addMtxCurrency(quantity);
        } else if (itemLower === "accountresource:athenaseasonalxp") {
          athena.stats.attributes.xp = (athena.stats.attributes.xp || 0) + quantity;
          athena.stats.attributes.book_xp =
            (athena.stats.attributes.book_xp || 0) + quantity;
          athenaChanges.push({
            changeType: "statModified",
            name: "xp",
            value: athena.stats.attributes.xp,
          });
          athenaChanges.push({
            changeType: "statModified",
            name: "book_xp",
            value: athena.stats.attributes.book_xp,
          });
        } else if (itemLower === "accountresource:athenaseasonalbp") {
          // Battle stars: 10 stars = 1 tier. Stored in book_xp remainder for stars seasons.
          athena.stats.attributes.book_xp =
            (athena.stats.attributes.book_xp || 0) + quantity * 8000;
          athenaChanges.push({
            changeType: "statModified",
            name: "book_xp",
            value: athena.stats.attributes.book_xp,
          });
        } else if (itemLower.startsWith("homebasebanner")) {
          let itemFound = false;
          if (commonCore && commonCore.items) {
            for (const key in commonCore.items) {
              if (
                commonCore.items[key]?.templateId?.toLowerCase() === itemLower
              ) {
                itemFound = true;
                break;
              }
            }
            if (!itemFound) {
              const bannerId = uuidv4();
              const bannerItem = {
                templateId: item,
                attributes: { item_seen: false },
                quantity: 1,
              };
              commonCore.items[bannerId] = bannerItem;
              if (commonCoreChanges) {
                commonCoreChanges.push({
                  changeType: "itemAdded",
                  itemId: bannerId,
                  item: bannerItem,
                });
              }
            }
          }
        } else if (
          itemLower.startsWith("athena") ||
          itemLower.startsWith("token:") ||
          itemLower.startsWith("challengebundle")
        ) {
          let itemFound = false;
          for (const key in athena.items) {
            if (athena.items[key]?.templateId?.toLowerCase() === itemLower) {
              itemFound = true;
              break;
            }
          }
          if (!itemFound) {
            const newItemId = uuidv4();
            const newItem = {
              templateId: item,
              attributes: {
                max_level_bonus: 0,
                level: 1,
                item_seen: false,
                xp: 0,
                variants: [],
                favorite: false,
              },
              quantity: quantity,
            };
            athena.items[newItemId] = newItem;
            athenaChanges.push({
              changeType: "itemAdded",
              itemId: newItemId,
              item: newItem,
            });
          }
        }

        lootList.push({
          itemType: item,
          itemGuid: item,
          quantity: quantity,
        });
      }
    };

    const maxTiers = Math.min(endTier, 100);
    for (let i = startTier; i < maxTiers; i++) {
      const freeTier = battlePass.freeRewards?.[i] || {};
      processItemTier(freeTier);

      if (isPaid) {
        const paidTier = battlePass.paidRewards?.[i] || {};
        processItemTier(paidTier);
      }
    }

    return lootList;
  }

  /**
   * Load Quests from static/quests.json
   */
  public getQuestsData(): any {
    if (!this.questsData) {
      if (fs.existsSync(this.questsPath)) {
        try {
          this.questsData = JSON.parse(fs.readFileSync(this.questsPath, "utf8"));
        } catch (e) {
          console.error("Failed to load quests.json:", e);
          this.questsData = {};
        }
      } else {
        this.questsData = {};
      }
    }
    return this.questsData;
  }

  public markGiftReceived(accountId: string) {
    this.giftReceived.set(accountId, true);
  }

  public consumeGiftReceived(accountId: string): boolean {
    const pending = this.giftReceived.get(accountId) === true;
    if (pending) this.giftReceived.set(accountId, false);
    return pending;
  }

  public getCatalogStorefronts(season: number): any[] {
    const all = this.getSeasonStorefronts();
    const names = new Set([`BRSeason${season}`]);
    if (season <= 2) names.add("BRSeasonStorefront");

    return all
      .filter((sf) => names.has(sf.name))
      .map((sf) => {
        const cloned = JSON.parse(JSON.stringify(sf));
        const bp = this.getBattlePassData(season);
        for (const entry of cloned.catalogEntries || []) {
          const isTier = bp && entry.offerId === bp.tierOfferId;
          const isPass =
            bp &&
            (entry.offerId === bp.battlePassOfferId ||
              entry.offerId === bp.battleBundleOfferId);
          if (isPass) {
            entry.giftInfo = {
              bIsEnabled: true,
              forcedGiftBoxTemplateId: "GiftBox:gb_battlepasspurchased",
              purchaseRequirements: [],
              giftRecordIds: [],
            };
          } else if (isTier) {
            entry.giftInfo = {
              bIsEnabled: false,
              forcedGiftBoxTemplateId: "",
              purchaseRequirements: [],
              giftRecordIds: [],
            };
          }
        }
        return cloned;
      });
  }

  public findShopOrBattlePassOffer(
    offerId: string,
    season: number,
    shop: any
  ): { name: string; offerId: any; season: number } | null {
    const bpOffer = this.findOffer(offerId, season);
    if (bpOffer) return bpOffer;

    for (const sf of shop?.storefronts || []) {
      const found = sf.catalogEntries?.find((e: any) => e.offerId === offerId);
      if (found) {
        return { name: sf.name, offerId: found, season };
      }
    }
    return null;
  }

  public ensureSeasonStats(athena: any, season: number): boolean {
    if (!athena.stats) athena.stats = {};
    if (!athena.stats.attributes) athena.stats.attributes = {};
    const attrs = athena.stats.attributes;
    let changed = false;

    const invalidDefaults =
      typeof attrs.book_level !== "number" ||
      attrs.book_level < 1 ||
      attrs.season_num !== season;

    if (invalidDefaults) {
      if (attrs.season_num !== season) {
        attrs.book_purchased = false;
        attrs.book_level = 1;
        attrs.book_xp = 0;
        attrs.level = typeof attrs.level === "number" && attrs.level > 0 ? attrs.level : 1;
        if (typeof attrs.xp !== "number" || attrs.xp < 0) attrs.xp = 0;
        attrs.season_match_boost = 0;
        attrs.season_friend_match_boost = 0;
      } else {
        if (typeof attrs.book_level !== "number" || attrs.book_level < 1) {
          attrs.book_level = 1;
        }
        if (typeof attrs.book_xp !== "number" || attrs.book_xp < 0) {
          attrs.book_xp = 0;
        }
        if (attrs.book_purchased == null) attrs.book_purchased = false;
      }
      attrs.season_num = season;
      changed = true;
    }

    if (typeof attrs.season_match_boost !== "number") {
      attrs.season_match_boost = 0;
      changed = true;
    }
    if (typeof attrs.season_friend_match_boost !== "number") {
      attrs.season_friend_match_boost = 0;
      changed = true;
    }
    if (typeof attrs.book_purchased !== "boolean") {
      attrs.book_purchased = false;
      changed = true;
    }
    if (!attrs.quest_manager || typeof attrs.quest_manager !== "object") {
      attrs.quest_manager = {
        dailyLoginInterval: "2017-01-01T00:00:00.000Z",
        dailyQuestRerolls: 1,
      };
      changed = true;
    }
    if (!athena.items) athena.items = {};
    return changed;
  }

  public xpPerLevel(season: number): number {
    return season >= 11 ? 80000 : 50000;
  }

  public deductMtx(
    commonCore: any,
    profile0: any | undefined,
    amount: number,
    commonCoreChanges: any[]
  ): { ok: boolean; error?: string } {
    if (amount <= 0) return { ok: true };

    const platform =
      commonCore?.stats?.attributes?.current_mtx_platform?.toLowerCase() ||
      "epicpc";

    for (const key in commonCore.items || {}) {
      const item = commonCore.items[key];
      if (!item?.templateId?.toLowerCase().startsWith("currency:mtx")) continue;
      const itemPlatform = (item.attributes?.platform || "").toLowerCase();
      if (itemPlatform !== platform && itemPlatform !== "shared") continue;

      if ((item.quantity || 0) < amount) {
        return {
          ok: false,
          error: `You cannot afford this item (${amount}), you only have ${item.quantity}.`,
        };
      }

      item.quantity -= amount;
      commonCoreChanges.push({
        changeType: "itemQuantityChanged",
        itemId: key,
        quantity: item.quantity,
      });

      if (profile0?.items?.[key]) {
        profile0.items[key].quantity = item.quantity;
      }
      return { ok: true };
    }

    return { ok: false, error: `You cannot afford this item (${amount}).` };
  }

  public bumpRevision(profile: any) {
    profile.rvn = (profile.rvn || 0) + 1;
    profile.commandRevision = (profile.commandRevision || 0) + 1;
    profile.updated = new Date().toISOString();
  }

  public grantNoBundleToken(commonCore: any, season: number, changes: any[]) {
    const tokenKey = `Token:Athena_S${season}_NoBattleBundleOption_Token`;
    const tokenData = {
      templateId: `Token:athena_s${season}_nobattlebundleoption_token`,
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
    changes.push({
      changeType: "itemAdded",
      itemId: tokenKey,
      item: tokenData,
    });
  }

  public addGiftBox(
    commonCore: any,
    templateId: string,
    lootList: any[],
    fromAccountId: string,
    personalMessage: string,
    changes?: any[]
  ) {
    const giftBoxId = uuidv4();
    const giftBox = {
      templateId,
      attributes: {
        max_level_bonus: 0,
        fromAccountId,
        lootList,
        params: { userMessage: personalMessage || "" },
        level: 1,
        giftedOn: new Date().toISOString(),
      },
      quantity: 1,
    };
    commonCore.items[giftBoxId] = giftBox;
    changes?.push({
      changeType: "itemAdded",
      itemId: giftBoxId,
      item: giftBox,
    });
    return giftBoxId;
  }

  public applyXp(
    params: {
      athena: any;
      commonCore: any;
      profile0?: any;
      season: number;
      amount: number;
      athenaChanges: any[];
      commonCoreChanges?: any[];
    }
  ): any[] {
    const { athena, commonCore, profile0, season, amount, athenaChanges, commonCoreChanges } =
      params;
    if (!amount) return [];

    this.ensureSeasonStats(athena, season);
    athena.stats.attributes.xp = (athena.stats.attributes.xp || 0) + amount;
    athena.stats.attributes.book_xp = (athena.stats.attributes.book_xp || 0) + amount;

    const perLevel = this.xpPerLevel(season);
    const startTier = athena.stats.attributes.book_level || 1;
    while (
      athena.stats.attributes.book_xp >= perLevel &&
      athena.stats.attributes.book_level < 100
    ) {
      athena.stats.attributes.book_xp -= perLevel;
      athena.stats.attributes.book_level += 1;
      if (typeof athena.stats.attributes.level === "number") {
        athena.stats.attributes.level += 1;
      }
    }

    const endTier = athena.stats.attributes.book_level || 1;
    let loot: any[] = [];
    if (endTier > startTier) {
      const bp = this.getBattlePassData(season);
      if (bp) {
        loot = this.grantTierRewards({
          athena,
          commonCore,
          profile0,
          battlePass: bp,
          startTier,
          endTier,
          isPaid: !!athena.stats.attributes.book_purchased,
          athenaChanges,
          commonCoreChanges,
        });
      }
    }

    athenaChanges.push({
      changeType: "statModified",
      name: "xp",
      value: athena.stats.attributes.xp,
    });
    athenaChanges.push({
      changeType: "statModified",
      name: "book_xp",
      value: athena.stats.attributes.book_xp,
    });
    athenaChanges.push({
      changeType: "statModified",
      name: "book_level",
      value: athena.stats.attributes.book_level,
    });
    if (typeof athena.stats.attributes.level === "number") {
      athenaChanges.push({
        changeType: "statModified",
        name: "level",
        value: athena.stats.attributes.level,
      });
    }
    return loot;
  }

  public purchaseBattlePassOffer(params: {
    offerId: string;
    purchaseQuantity: number;
    season: number;
    athena: any;
    commonCore: any;
    profile0?: any;
    catalogEntry: any;
  }): {
    ok: boolean;
    error?: string;
    athenaChanges: any[];
    commonCoreChanges: any[];
    lootList: any[];
    isBattlePass: boolean;
  } {
    const {
      offerId,
      purchaseQuantity,
      season,
      athena,
      commonCore,
      profile0,
      catalogEntry,
    } = params;

    const bp = this.getBattlePassData(season);
    const empty = {
      ok: false,
      athenaChanges: [] as any[],
      commonCoreChanges: [] as any[],
      lootList: [] as any[],
      isBattlePass: false,
    };
    if (!bp) return { ...empty, error: `Battle Pass data not found for season ${season}.` };

    const kinds = this.isBattlePassOffer(offerId, season);
    if (!kinds.isBattlePass && !kinds.isBundle && !kinds.isTier) {
      return { ...empty, error: "not_bp" };
    }

    this.ensureSeasonStats(athena, season);
    const athenaChanges: any[] = [];
    const commonCoreChanges: any[] = [];
    const qty = Math.max(1, purchaseQuantity || 1);
    const unitPrice = catalogEntry?.prices?.[0]?.finalPrice || 0;
    const totalPrice = kinds.isTier ? unitPrice * qty : unitPrice;

    if (catalogEntry?.prices?.[0]?.currencyType?.toLowerCase() === "mtxcurrency") {
      const paid = this.deductMtx(commonCore, profile0, totalPrice, commonCoreChanges);
      if (!paid.ok) return { ...empty, error: paid.error, isBattlePass: true };
    }

    if (kinds.isBattlePass || kinds.isBundle) {
      if (athena.stats.attributes.book_purchased) {
        return {
          ...empty,
          error: "You already own the Battle Pass.",
          isBattlePass: true,
        };
      }

      athena.stats.attributes.book_purchased = true;
      this.grantNoBundleToken(commonCore, season, commonCoreChanges);

      if (kinds.isBundle) {
        athena.stats.attributes.book_level = Math.min(
          100,
          (athena.stats.attributes.book_level || 1) + 25
        );
      }

      const endingTier = athena.stats.attributes.book_level || 1;
      const lootList = this.grantTierRewards({
        athena,
        commonCore,
        profile0,
        battlePass: bp,
        startTier: 0,
        endTier: endingTier,
        isPaid: true,
        athenaChanges,
        commonCoreChanges,
      });

      this.addGiftBox(
        commonCore,
        season <= 4 ? "GiftBox:gb_battlepass" : "GiftBox:gb_battlepasspurchased",
        lootList,
        "",
        "",
        commonCoreChanges
      );

      athenaChanges.push({
        changeType: "statModified",
        name: "book_purchased",
        value: true,
      });
      athenaChanges.push({
        changeType: "statModified",
        name: "book_level",
        value: athena.stats.attributes.book_level,
      });

      return {
        ok: true,
        athenaChanges,
        commonCoreChanges,
        lootList,
        isBattlePass: true,
      };
    }

    const startingTier = athena.stats.attributes.book_level || 1;
    athena.stats.attributes.book_level = Math.min(100, startingTier + qty);
    const endingTier = athena.stats.attributes.book_level;
    const lootList = this.grantTierRewards({
      athena,
      commonCore,
      profile0,
      battlePass: bp,
      startTier: startingTier,
      endTier: endingTier,
      isPaid: !!athena.stats.attributes.book_purchased,
      athenaChanges,
      commonCoreChanges,
    });

    this.addGiftBox(
      commonCore,
      "GiftBox:gb_battlepass",
      lootList,
      "",
      "",
      commonCoreChanges
    );
    athenaChanges.push({
      changeType: "statModified",
      name: "book_level",
      value: athena.stats.attributes.book_level,
    });

    return {
      ok: true,
      athenaChanges,
      commonCoreChanges,
      lootList,
      isBattlePass: true,
    };
  }

  public giftBattlePass(params: {
    offerId: string;
    season: number;
    senderId: string;
    senderCommonCore: any;
    senderProfile0?: any;
    receiverIds: string[];
    catalogEntry: any;
    giftWrapTemplateId: string;
    personalMessage: string;
  }): { ok: boolean; error?: string; commonCoreChanges: any[] } {
    const {
      offerId,
      season,
      senderId,
      senderCommonCore,
      senderProfile0,
      receiverIds,
      catalogEntry,
      giftWrapTemplateId,
      personalMessage,
    } = params;

    const bp = this.getBattlePassData(season);
    if (!bp) return { ok: false, error: `Battle Pass data not found for season ${season}.`, commonCoreChanges: [] };

    if (offerId !== bp.battlePassOfferId && offerId !== bp.battleBundleOfferId) {
      return { ok: false, error: "not_bp", commonCoreChanges: [] };
    }

    const commonCoreChanges: any[] = [];
    const price =
      (catalogEntry?.prices?.[0]?.finalPrice || 0) * receiverIds.length;

    if (catalogEntry?.prices?.[0]?.currencyType?.toLowerCase() === "mtxcurrency") {
      const paid = this.deductMtx(senderCommonCore, senderProfile0, price, commonCoreChanges);
      if (!paid.ok) return { ok: false, error: paid.error, commonCoreChanges: [] };
    }

    for (const receiverId of receiverIds) {
      const rAthena = this.getAccountProfile(receiverId, "athena");
      const rCommonCore = this.getAccountProfile(receiverId, "common_core");
      const rProfile0 = this.getAccountProfile(receiverId, "profile0");
      this.ensureSeasonStats(rAthena, season);

      if (rCommonCore.stats?.attributes?.allowed_to_receive_gifts === false) {
        return {
          ok: false,
          error: `User ${receiverId} has disabled receiving gifts.`,
          commonCoreChanges: [],
        };
      }
      if (rAthena.stats.attributes.book_purchased) {
        return {
          ok: false,
          error: `User ${receiverId} already owns the Battle Pass.`,
          commonCoreChanges: [],
        };
      }

      rAthena.stats.attributes.book_purchased = true;
      this.grantNoBundleToken(rCommonCore, season, []);

      if (offerId === bp.battleBundleOfferId) {
        rAthena.stats.attributes.book_level = Math.min(
          100,
          (rAthena.stats.attributes.book_level || 1) + 25
        );
      }

      const lootList = this.grantTierRewards({
        athena: rAthena,
        commonCore: rCommonCore,
        profile0: rProfile0,
        battlePass: bp,
        startTier: 0,
        endTier: rAthena.stats.attributes.book_level || 1,
        isPaid: true,
        athenaChanges: [],
        commonCoreChanges: [],
      });

      this.addGiftBox(
        rCommonCore,
        giftWrapTemplateId || "GiftBox:gb_battlepasspurchased",
        lootList,
        senderId,
        personalMessage
      );
      if (rProfile0?.items) {
        // mirror last gift box
      }

      this.bumpRevision(rAthena);
      this.bumpRevision(rCommonCore);
      this.bumpRevision(rProfile0);
      this.saveAccountProfile(receiverId, "athena", rAthena);
      this.saveAccountProfile(receiverId, "common_core", rCommonCore);
      this.saveAccountProfile(receiverId, "profile0", rProfile0);
      this.markGiftReceived(receiverId);
    }

    return { ok: true, commonCoreChanges };
  }

  public seasonQuestKey(season: number): string {
    return `Season${season < 10 ? `0${season}` : season}`;
  }

  public clientQuestLogin(athena: any, season: number): any[] {
    const changes: any[] = [];
    this.ensureSeasonStats(athena, season);
    const quests = this.getQuestsData();
    const dateFormat = new Date().toISOString().split("T")[0];
    const seasonKey = this.seasonQuestKey(season);
    const seasonQuestIDS = quests[seasonKey];
    const dailyQuestIDS = quests.Daily || [];

    let questCount = 0;
    for (const key in athena.items) {
      if (athena.items[key]?.templateId?.toLowerCase().startsWith("quest:athenadaily")) {
        questCount += 1;
      }
    }

    let shouldGiveQuest = true;
    const qm = athena.stats.attributes.quest_manager;
    if (qm?.dailyLoginInterval?.includes?.("T")) {
      const dailyLoginDate = qm.dailyLoginInterval.split("T")[0];
      if (dailyLoginDate === dateFormat) {
        shouldGiveQuest = false;
      } else {
        shouldGiveQuest = true;
        if ((qm.dailyQuestRerolls || 0) <= 0) qm.dailyQuestRerolls = 1;
      }
    }

    if (questCount < 3 && shouldGiveQuest && dailyQuestIDS.length > 0) {
      const selected: any[] = [];
      let guard = 0;
      while (selected.length < 3 && guard < 50) {
        guard += 1;
        const quest = dailyQuestIDS[Math.floor(Math.random() * dailyQuestIDS.length)];
        const owned = Object.values(athena.items).some(
          (item: any) =>
            item?.templateId?.toLowerCase() === quest.templateId.toLowerCase()
        );
        if (!owned && !selected.includes(quest)) selected.push(quest);
      }

      for (const quest of selected) {
        const id = uuidv4();
        const item: any = {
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
        for (const obj of quest.objectives || []) {
          item.attributes[`completion_${String(obj).toLowerCase()}`] = 0;
        }
        athena.items[id] = item;
        changes.push({ changeType: "itemAdded", itemId: id, item });
      }

      athena.stats.attributes.quest_manager.dailyLoginInterval = new Date().toISOString();
      changes.push({
        changeType: "statModified",
        name: "quest_manager",
        value: athena.stats.attributes.quest_manager,
      });
    }

    const prefix = season < 10 ? `0${season}` : `${season}`;
    for (const key of Object.keys(athena.items)) {
      if (
        key.startsWith("QS") &&
        Number.isInteger(Number(key[2])) &&
        Number.isInteger(Number(key[3])) &&
        key[4] === "-" &&
        !key.startsWith(`QS${prefix}-`)
      ) {
        delete athena.items[key];
        changes.push({ changeType: "itemRemoved", itemId: key });
      }
    }

    if (!seasonQuestIDS) return changes;

    const questsToAdd: string[] = [];

    for (const scheduleId in seasonQuestIDS.ChallengeBundleSchedules || {}) {
      if (athena.items[scheduleId]) continue;
      const schedule = seasonQuestIDS.ChallengeBundleSchedules[scheduleId];
      athena.items[scheduleId] = {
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
      changes.push({
        changeType: "itemAdded",
        itemId: scheduleId,
        item: athena.items[scheduleId],
      });
    }

    for (const bundleId in seasonQuestIDS.ChallengeBundles || {}) {
      if (athena.items[bundleId]) {
        const existing = athena.items[bundleId].attributes?.grantedquestinstanceids || [];
        for (const qid of existing) questsToAdd.push(qid);
        continue;
      }
      const bundle = seasonQuestIDS.ChallengeBundles[bundleId];
      athena.items[bundleId] = {
        templateId: bundle.templateId,
        attributes: {
          has_unlock_by_completion: false,
          num_quests_completed: 0,
          level: 0,
          grantedquestinstanceids: bundle.grantedquestinstanceids,
          item_seen: true,
          max_allowed_bundle_level: 0,
          num_granted_bundle_quests: (bundle.grantedquestinstanceids || []).length,
          max_level_bonus: 0,
          challenge_bundle_schedule_id: bundle.challenge_bundle_schedule_id,
          num_progress_quests_completed: 0,
          xp: 0,
          favorite: false,
        },
        quantity: 1,
      };
      for (const qid of bundle.grantedquestinstanceids || []) questsToAdd.push(qid);
      changes.push({
        changeType: "itemAdded",
        itemId: bundleId,
        item: athena.items[bundleId],
      });
    }

    for (const questId of questsToAdd) {
      if (athena.items[questId]) continue;
      const quest = seasonQuestIDS.Quests?.[questId];
      if (!quest) continue;
      const item: any = {
        templateId: quest.templateId,
        attributes: {
          creation_time: new Date().toISOString(),
          level: -1,
          item_seen: true,
          sent_new_notification: true,
          challenge_bundle_id: quest.challenge_bundle_id || "",
          xp_reward_scalar: 1,
          quest_state: "Active",
          last_state_change_time: new Date().toISOString(),
          max_level_bonus: 0,
          xp: 0,
          favorite: false,
        },
        quantity: 1,
      };
      for (const obj in quest.objectives || {}) {
        item.attributes[`completion_${obj}`] = 0;
      }
      athena.items[questId] = item;
      changes.push({ changeType: "itemAdded", itemId: questId, item });
    }

    return changes;
  }

  public updateQuestObjectives(
    athena: any,
    commonCore: any,
    profile0: any | undefined,
    season: number,
    advance: Array<{ statName: string; count: number }>
  ): any[] {
    const changes: any[] = [];
    if (!Array.isArray(advance)) return changes;

    const quests = this.getQuestsData();
    const seasonQuestIDS = quests[this.seasonQuestKey(season)];

    for (const step of advance) {
      if (!step?.statName) continue;
      const stat = String(step.statName).toLowerCase();
      const count = step.count || 0;

      for (const itemId in athena.items) {
        const item = athena.items[itemId];
        if (!item?.templateId?.toLowerCase().startsWith("quest:")) continue;

        const attrName = `completion_${stat}`;
        const hasObjective = Object.keys(item.attributes || {}).some(
          (k) => k.toLowerCase() === attrName
        );
        if (!hasObjective) continue;

        item.attributes[attrName] = count;
        changes.push({
          changeType: "itemAttrChanged",
          itemId,
          attributeName: attrName,
          attributeValue: count,
        });

        if (String(item.attributes.quest_state || "").toLowerCase() === "claimed") continue;

        let incomplete = false;
        for (const k in item.attributes) {
          if (k.toLowerCase().startsWith("completion_") && item.attributes[k] == 0) {
            incomplete = true;
            break;
          }
        }

        if (!incomplete) {
          item.attributes.quest_state = "Claimed";
          changes.push({
            changeType: "itemAttrChanged",
            itemId,
            attributeName: "quest_state",
            attributeValue: "Claimed",
          });

          let xpReward = 1000;
          let stars = 0;
          const defs = seasonQuestIDS?.Quests || {};
          for (const qid in defs) {
            if (defs[qid].templateId?.toLowerCase() === item.templateId.toLowerCase()) {
              for (const reward of defs[qid].rewards || []) {
                const tid = String(reward.templateId || "").toLowerCase();
                if (tid === "accountresource:athenaseasonalxp") xpReward = reward.quantity || xpReward;
                if (tid === "accountresource:athenaseasonalbp") stars += reward.quantity || 0;
              }
              break;
            }
          }
          if (stars > 0) xpReward += stars * 8000;
          this.applyXp({
            athena,
            commonCore,
            profile0,
            season,
            amount: xpReward,
            athenaChanges: changes,
          });
        }
      }
    }

    return changes;
  }
}

export default BattlePassService;
