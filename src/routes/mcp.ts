import type { Hono } from "hono";
import app from "..";
import fs from "node:fs";
import path from "node:path";
import { v4 as uuidv4 } from "uuid";
import getVersion from "../shared/utils/version";
import { Vyne } from "../shared/constants/errors";
import BattlePassMcpHandler from "../core/services/battlepass/battlepass-mcp";
import BattlePassService from "../core/services/battlepass/battlepass-service";
import WinterfestService from "../core/services/winterfest/winterfest-service";
import VbucksStoreService from "../core/services/vbucks/vbucks-store-service";
import LockerService from "../core/services/locker/locker-service";
import { ShopGenerator } from "../core/services/shop/shop-generator";

const userpath = new Set();
const profilesDir = path.join(__dirname, "..", "..", "static", "profiles");
const bpService = BattlePassService.getInstance();
const vbucksStore = VbucksStoreService.getInstance();
const lockerService = LockerService.getInstance();
const shopGenerator = new ShopGenerator();

export default function (app: Hono) {
  app.post(
    "/fortnite/api/game/v2/profile/:accountId/:type/:operation",
    async (c) => {
      const body = await c.req.json().catch(() => ({}));
      const ver = getVersion(c);
      let MultiUpdate: any = [];
      let Notifications: any = [];
      let profileChanges: any = [];
      let BaseRevision = 0;
      let profile: any;

      const query = c.req.query();
      const accountId = c.req.param("accountId");

      if (!query.profileId) {
        return c.text("Profile ID not found", 404);
      }

      const profileId = query.profileId;

      const accountProfilesDir = path.join(profilesDir, accountId);
      if (!fs.existsSync(accountProfilesDir)) {
        fs.mkdirSync(accountProfilesDir, { recursive: true });
      }

      const templateFiles = fs
        .readdirSync(profilesDir)
        .filter((f) => f.endsWith(".json"));

      templateFiles.forEach((file) => {
        // Skip template variants or backups from being copied directly
        if (file.includes("_defaults") || file.includes("_backup")) return;

        const templatePath = path.join(profilesDir, file);
        const accountProfilePath = path.join(accountProfilesDir, file);

        if (!fs.existsSync(accountProfilePath)) {
          if (file === "profile_athena.json" && !lockerService.isFullLocker()) {
            const templateAthena = JSON.parse(fs.readFileSync(templatePath, "utf8"));
            const defaultAthena = lockerService.buildDefaultAthenaProfile(templateAthena);
            fs.writeFileSync(accountProfilePath, JSON.stringify(defaultAthena, null, 2));
          } else {
            fs.copyFileSync(templatePath, accountProfilePath);
          }
        }
      });

      const profilePath = path.join(
        accountProfilesDir,
        `profile_${profileId}.json`
      );

      if (!fs.existsSync(profilePath)) {
        const templatePath = path.join(
          profilesDir,
          `profile_${profileId}.json`
        );
        if (fs.existsSync(templatePath)) {
          fs.copyFileSync(templatePath, profilePath);
        } else if (templateFiles.length > 0) {
          fs.copyFileSync(
            path.join(profilesDir, templateFiles[0]),
            profilePath
          );
        } else {
          fs.writeFileSync(
            profilePath,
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

      profile = JSON.parse(fs.readFileSync(profilePath, "utf8"));
      if (!profile.rvn) profile.rvn = 0;
      if (!profile.items) profile.items = {};
      if (!profile.stats) profile.stats = {};
      if (!profile.stats.attributes) profile.stats.attributes = {};
      if (!profile.commandRevision) profile.commandRevision = 0;

      // Synchronize Athena profile with bFullLocker option in config.ini
      if (profileId === "athena") {
        const syncResult = lockerService.syncProfileLockerMode(
          accountProfilesDir,
          profileId,
          profile
        );
        if (syncResult.changed) {
          profile = syncResult.profile;
          fs.writeFileSync(profilePath, JSON.stringify(profile, null, 2));
        }
      }

      BaseRevision = profile ? profile.rvn : 0;

      switch (c.req.param("operation")) {
        case "QueryProfile":
          if (profileId === "athena") {
            profile.stats.attributes.season_num = ver.season;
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

            WinterfestService.getInstance().ensureWinterfestItems(profile, profileChanges);
          }
          if (profileId === "common_core" || profileId === "profile0") {
            if (!profile.stats.attributes.mtx_purchase_history) {
              profile.stats.attributes.mtx_purchase_history = {
                refundsUsed: 0,
                refundCredits: 3,
                purchases: [],
              };
            }
          }
          break;
        case "RedeemRealMoneyPurchases":
          break;
        case "CancelPurchase":
        case "RefundMtxPurchase": {
          const purchaseId = body.purchaseId;
          if (!purchaseId) {
            return c.json(
              {
                errorCode: "errors.com.epicgames.validation.validation_failed",
                errorMessage: "purchaseId is required",
                numericErrorCode: 1040,
                originatingService: "Fortnite",
                intent: "prod",
              },
              400
            );
          }

          if (!profile.stats.attributes.mtx_purchase_history) {
            profile.stats.attributes.mtx_purchase_history = {
              refundsUsed: 0,
              refundCredits: 3,
              purchases: [],
            };
          }

          const history = profile.stats.attributes.mtx_purchase_history;
          if (!Array.isArray(history.purchases)) history.purchases = [];

          const purchase = history.purchases.find(
            (p: any) => p.purchaseId === purchaseId
          );

          if (!purchase || purchase.refundDate) {
            return c.json(
              {
                errorCode: "errors.com.epicgames.modules.gamesubcatalog.purchase_not_found",
                errorMessage: `Purchase ID ${purchaseId} not found or already refunded`,
                numericErrorCode: 28004,
                originatingService: "Fortnite",
                intent: "prod",
              },
              404
            );
          }

          const isQuickReturn = body.quickReturn === true;

          if (!isQuickReturn && (history.refundCredits ?? 0) <= 0) {
            return c.json(
              {
                errorCode: "errors.com.epicgames.modules.gamesubcatalog.no_refund_credits",
                errorMessage: "No refund tickets remaining",
                numericErrorCode: 28004,
                originatingService: "Fortnite",
                intent: "prod",
              },
              400
            );
          }

          // 1. Revoke the items from athena profile
          const athenaPath = path.join(accountProfilesDir, "profile_athena.json");
          let athena: any = null;
          let athenaModified = false;
          const athenaChanges: any[] = [];

          if (fs.existsSync(athenaPath)) {
            try {
              athena = JSON.parse(fs.readFileSync(athenaPath, "utf8"));
            } catch {}
          }

          if (athena && athena.items) {
            for (const loot of purchase.lootResult || []) {
              if (loot.itemType?.toLowerCase().startsWith("currency:")) continue;

              let targetId = loot.itemGuid;
              if (!athena.items[targetId]) {
                for (const [key, val] of Object.entries(athena.items as Record<string, any>)) {
                  if (val?.templateId?.toLowerCase() === loot.itemType?.toLowerCase()) {
                    targetId = key;
                    break;
                  }
                }
              }

              if (targetId && athena.items[targetId]) {
                delete athena.items[targetId];
                athenaChanges.push({
                  changeType: "itemRemoved",
                  itemId: targetId,
                });
                athenaModified = true;

                // If equipped in sandbox_loadout, unequip it
                const loadout = athena.items["sandbox_loadout"];
                if (loadout?.attributes?.locker_slots_data?.slots) {
                  const slots = loadout.attributes.locker_slots_data.slots;
                  for (const slotKey of Object.keys(slots)) {
                    if (Array.isArray(slots[slotKey]?.items)) {
                      slots[slotKey].items = slots[slotKey].items.map((x: string) =>
                        x === targetId || x === loot.itemType ? "" : x
                      );
                    }
                  }
                }
              }
            }

            if (athenaModified) {
              athena.rvn = (athena.rvn || 0) + 1;
              athena.commandRevision = (athena.commandRevision || 0) + 1;
              athena.updated = new Date().toISOString();
              fs.writeFileSync(athenaPath, JSON.stringify(athena, null, 2));

              MultiUpdate.push({
                profileRevision: athena.rvn,
                profileId: "athena",
                profileChangesBaseRevision: athena.rvn - 1,
                profileChanges: athenaChanges,
                profileCommandRevision: athena.commandRevision,
              });
            }
          }

          // 2. Refund V-Bucks back to the profile
          const refundAmount = purchase.totalMtxPaid || 0;
          let foundMtx = false;
          let newBalance = refundAmount;

          for (const key in profile.items) {
            if (profile.items[key]?.templateId?.toLowerCase().startsWith("currency:mtx")) {
              profile.items[key].quantity = (profile.items[key].quantity || 0) + refundAmount;
              newBalance = profile.items[key].quantity;
              profileChanges.push({
                changeType: "itemQuantityChanged",
                itemId: key,
                quantity: profile.items[key].quantity,
              });
              foundMtx = true;
              break;
            }
          }

          if (!foundMtx) {
            profile.items["Currency:MtxPurchased"] = {
              templateId: "Currency:MtxPurchased",
              attributes: { platform: "EpicPC" },
              quantity: refundAmount,
            };
            profileChanges.push({
              changeType: "itemAdded",
              itemId: "Currency:MtxPurchased",
              item: profile.items["Currency:MtxPurchased"],
            });
            newBalance = refundAmount;
          }

          // Mirror to profile0 or common_core
          const otherProfileId = profileId === "common_core" ? "profile0" : "common_core";
          const otherProfilePath = path.join(accountProfilesDir, `profile_${otherProfileId}.json`);
          if (fs.existsSync(otherProfilePath)) {
            try {
              const other = JSON.parse(fs.readFileSync(otherProfilePath, "utf8"));
              if (other && other.items) {
                for (const key in other.items) {
                  if (other.items[key]?.templateId?.toLowerCase().startsWith("currency:mtx")) {
                    other.items[key].quantity = newBalance;
                    break;
                  }
                }
                other.rvn = (other.rvn || 0) + 1;
                fs.writeFileSync(otherProfilePath, JSON.stringify(other, null, 2));
              }
            } catch {}
          }

          // 3. Update mtx_purchase_history
          purchase.refundDate = new Date().toISOString();
          if (!isQuickReturn) {
            history.refundsUsed = (history.refundsUsed || 0) + 1;
            history.refundCredits = Math.max(0, (history.refundCredits ?? 3) - 1);
          }

          profileChanges.push({
            changeType: "statModified",
            name: "mtx_purchase_history",
            value: history,
          });

          profile.rvn = (profile.rvn || 0) + 1;
          profile.commandRevision = (profile.commandRevision || 0) + 1;
          profile.updated = new Date().toISOString();

          break;
        }
        case "VerifyRealMoneyPurchase": {
          // If the profile was updated by the checkout page (/nexa/purchase/api/complete), reload from disk
          if (fs.existsSync(profilePath)) {
            try {
              profile = JSON.parse(fs.readFileSync(profilePath, "utf8"));
              if (!profile.stats) profile.stats = {};
              if (!profile.stats.attributes) profile.stats.attributes = {};
              if (!profile.items) profile.items = {};
            } catch {}
          }

          const receiptId = body.receiptId || body.receiptInfo;
          if (receiptId) {
            if (!profile.stats.attributes.in_app_purchases) {
              profile.stats.attributes.in_app_purchases = {
                receipts: [],
                ignoredReceipts: [],
                fulfillmentCountsByType: {},
              };
            }
            const iap = profile.stats.attributes.in_app_purchases;
            if (!Array.isArray(iap.receipts)) {
              iap.receipts = [];
            }
            const receiptStr = `EPIC:${receiptId}`;
            if (!iap.receipts.includes(receiptStr)) {
              iap.receipts.push(receiptStr);
            }
          }

          profile.rvn = (profile.rvn || 0) + 1;
          profile.commandRevision = (profile.commandRevision || 0) + 1;
          break;
        }
        case "SetHardcoreModifier":
          break;
        case "AthenaPinQuest":
          if (body.pinnedQuestId) {
            profile.stats.attributes.pinned_quest = body.pinnedQuestId;
            profileChanges.push({
              changeType: "statModified",
              name: "pinned_quest",
              value: profile.stats.attributes.pinned_quest,
            });
          }
          break;
        case "SetPartyAssistQuest":
          BattlePassMcpHandler.handleSetPartyAssistQuest({
            profile,
            body,
            profileChanges,
          });
          break;
        case "UpdateQuestClientObjectives":
          BattlePassMcpHandler.handleUpdateQuestClientObjectives({
            profile,
            body,
            profileChanges,
            ver,
          });
          break;
        case "FortRerollDailyQuest":
          BattlePassMcpHandler.handleFortRerollDailyQuest({
            profile,
            body,
            profileChanges,
          });
          break;
        case "RequestRestedStateIncrease":
          BattlePassMcpHandler.handleRequestRestedStateIncrease({
            profile,
            body,
            profileChanges,
          });
          break;
        case "MarkNewQuestNotificationSent":
          break;
        case "SetMtxPlatform":
          break;
        case "ClientQuestLogin":
          BattlePassMcpHandler.handleClientQuestLogin({
            profile,
            profileId,
            profileChanges,
            ver,
          });
          break;
        case "RefreshExpeditions":
          break;
        case "GiftCatalogEntry":
          {
            const giftResult = await BattlePassMcpHandler.handleGiftCatalogEntry({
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
            });
            return giftResult.response;
          }
        case "PurchaseCatalogEntry":
          {
            const useragent: any = c.req.header("user-agent");
            if (!useragent) return c.json(Vyne.internal.invalidUserAgent);

            // Handle Battle Pass purchase or Tier purchase first
            const bpResult = await BattlePassMcpHandler.handlePurchaseCatalogEntry({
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
            });

            if (bpResult.handled) {
              if (bpResult.response) return bpResult.response;
              break;
            }

            function findOffer(offerId: any) {
              const bpOffer = bpService.findOffer(offerId, ver.season);
              if (bpOffer) return bpOffer;

              const activeShop = shopGenerator.generateShop();
              for (const storefront of activeShop.storefronts || []) {
                const entry = storefront.catalogEntries?.find(
                  (i: any) => i.offerId == offerId
                );
                if (entry) return { name: storefront.name, offerId: entry };
              }

              let shop: any = {};
              switch (true) {
                case ver.build >= 30.1:
                  {
                    try {
                      shop = JSON.parse(
                        fs.readFileSync(path.join(__dirname, "../../static/shop/v3.json"), "utf8"),
                      );
                    } catch {}
                    break;
                  }
                case ver.build >= 26.3:
                  {
                    try {
                      shop = JSON.parse(
                        fs.readFileSync(path.join(__dirname, "../../static/shop/v2.json"), "utf8"),
                      );
                    } catch {}
                    break;
                  }
                default:
                  {
                    try {
                      shop = JSON.parse(
                        fs.readFileSync(path.join(__dirname, "../../static/shop/v1.json"), "utf8"),
                      );
                    } catch {}
                    break;
                  }
              }

              for (let storefront of shop.storefronts || []) {
                let findOfferId = storefront.catalogEntries?.find(
                  (i: any) => i.offerId == offerId
                );
                if (findOfferId)
                  return { name: storefront.name, offerId: findOfferId };
              }
            }

            let findOfferId = findOffer(body.offerId) as any;
            if (!findOfferId) return c.json(Vyne.storefront.invalidItem, 400);

            let notification: any = {
              type: "CatalogPurchase",
              primary: true,
              lootResult: {
                items: [],
              },
            };

            const athenaPath = path.join(accountProfilesDir, `profile_athena.json`);
            const athena = JSON.parse(fs.readFileSync(athenaPath, "utf8"));

            MultiUpdate.push({
              profileRevision: athena.rvn || 0,
              profileId: "athena",
              profileChangesBaseRevision: athena.rvn || 0,
              profileChanges: [],
              profileCommandRevision: athena.commandRevision || 0,
            });
            
            for (let value of findOfferId.offerId.itemGrants) {
              const ID = uuidv4();

              let itemExists = Object.values(athena.items).some(
                (item: any) =>
                  item && item.templateId && item.templateId.toLowerCase() === value.templateId.toLowerCase()
              );

              if (itemExists) return c.json(Vyne.storefront.alreadyOwned, 400);
              let variants: any = [];

              const Item = {
                templateId: value.templateId,
                attributes: {
                  item_seen: false,
                  variants: variants,
                  purchased_from_shop: true,
                },
                quantity: 1,
              };

              athena.items[ID] = Item;

              MultiUpdate[0].profileChanges.push({
                changeType: "itemAdded",
                itemId: ID,
                item: athena.items[ID],
              });

              notification.lootResult.items.push({
                itemType: Item.templateId,
                itemGuid: ID,
                itemProfile: "athena",
                quantity: 1,
              });
            }

            Notifications.push(notification);

            if (findOfferId.offerId.prices[0].currencyType.toLowerCase() === "mtxcurrency") {
              let paid = false;

              for (let key in profile.items) {
                if (!profile.items[key].templateId.toLowerCase().startsWith("currency:mtx"))
                  continue;

                let currencyPlatform = profile.items[key].attributes.platform;
                if (currencyPlatform.toLowerCase() !== profile.stats.attributes.current_mtx_platform.toLowerCase() && currencyPlatform.toLowerCase() !== "shared")
                  continue;

                if (profile.items[key].quantity < findOfferId.offerId.prices[0].finalPrice)
                  return c.json(Vyne.storefront.currencyInsufficient, 400);

                profile.items[key].quantity -= findOfferId.offerId.prices[0].finalPrice;

                profileChanges.push({
                  changeType: "itemQuantityChanged",
                  itemId: key,
                  quantity: profile.items[key].quantity,
                });

                paid = true;
                break;
              }

              if (!paid && findOfferId.offerId.prices[0].finalPrice > 0)
                return c.json(Vyne.storefront.currencyInsufficient, 400);

              // Record in mtx_purchase_history
              if (!profile.stats.attributes.mtx_purchase_history) {
                profile.stats.attributes.mtx_purchase_history = {
                  refundsUsed: 0,
                  refundCredits: 3,
                  purchases: [],
                };
              }
              const history = profile.stats.attributes.mtx_purchase_history;
              if (!Array.isArray(history.purchases)) history.purchases = [];

              const purchaseId = uuidv4();
              history.purchases.push({
                purchaseId,
                offerId: body.offerId,
                purchaseDate: new Date().toISOString(),
                freeRefundEligible: true,
                fulfillments: [],
                lootResult: notification.lootResult.items,
                totalMtxPaid: findOfferId.offerId.prices[0].finalPrice,
                metadata: {},
                gameContext: body.gameContext || "",
              });

              profileChanges.push({
                changeType: "statModified",
                name: "mtx_purchase_history",
                value: history,
              });

              // Mirror balance to profile0 if it exists
              const profile0Path = path.join(accountProfilesDir, "profile_profile0.json");
              if (fs.existsSync(profile0Path)) {
                try {
                  const p0 = JSON.parse(fs.readFileSync(profile0Path, "utf8"));
                  if (p0 && p0.items) {
                    for (const k in p0.items) {
                      if (p0.items[k]?.templateId?.toLowerCase().startsWith("currency:mtx")) {
                        p0.items[k].quantity = Math.max(0, (p0.items[k].quantity || 0) - findOfferId.offerId.prices[0].finalPrice);
                        break;
                      }
                    }
                    p0.rvn = (p0.rvn || 0) + 1;
                    fs.writeFileSync(profile0Path, JSON.stringify(p0, null, 2));
                  }
                } catch {}
              }

              if (MultiUpdate[0].profileChanges.length > 0) {
                athena.rvn += 1;
                athena.commandRevision += 1;
                athena.updated = new Date().toISOString();

                MultiUpdate[0].profileRevision = athena.rvn;
                MultiUpdate[0].profileCommandRevision = athena.commandRevision;
              }
            }

            if (profileChanges.length > 0) {
              athena.rvn += 1;
              athena.commandRevision += 1;
              athena.updated = new Date().toISOString();

              fs.writeFileSync(athenaPath, JSON.stringify(athena, null, 2));
            }

            break;
          }
        case "SetAffiliateName":
          const { affiliateName } = await c.req.json();
          profile.stats.attributes.mtx_affiliate_set_time =
            new Date().toISOString();
          profile.stats.attributes.mtx_affiliate = affiliateName;
          profileChanges.push({
            changeType: "statModified",
            name: "mtx_affiliate_set_time",
            value: profile.stats.attributes.mtx_affiliate_set_time,
          });

          profileChanges.push({
            changeType: "statModified",
            name: "mtx_affiliate",
            value: profile.stats.attributes.mtx_affiliate,
          });
          profile.rvn += 1;
          profile.commandRevision += 1;
          break;
        case "SetCosmeticLockerBanner": // br banner 2
          profile.stats.attributes.banner_icon = body.homebaseBannerIconId;
          profile.stats.attributes.banner_color = body.homebaseBannerColorId;

          profileChanges.push({
            changeType: "statModified",
            name: "banner_icon",
            value: profile.stats.attributes.banner_icon,
          });

          profileChanges.push({
            changeType: "statModified",
            name: "banner_color",
            value: profile.stats.attributes.banner_color,
          });
          profile.rvn += 1;
          profile.commandRevision += 1;
          break;
        case "SetBattleRoyaleBanner": // br banner 1
          profile.stats.attributes.banner_icon = body.homebaseBannerIconId;
          profile.stats.attributes.banner_color = body.homebaseBannerColorId;

          profileChanges.push({
            changeType: "statModified",
            name: "banner_icon",
            value: profile.stats.attributes.banner_icon,
          });

          profileChanges.push({
            changeType: "statModified",
            name: "banner_color",
            value: profile.stats.attributes.banner_color,
          });
          profile.rvn += 1;
          profile.commandRevision += 1;
          break;
        case "EquipBattleRoyaleCustomization": // br locker 1
          let statName;
          let itemToSlot;
          let itemToSlotID = body.itemToSlot;

          switch (body.slotName) {
            case "Character":
              statName = "favorite_character";
              itemToSlot = body.itemToSlot;
              profile.stats.attributes[statName] = itemToSlot;
              profileChanges.push({
                changeType: "statModified",
                name: statName,
                value: profile.stats.attributes[statName],
              });
              break;
            case "Backpack":
              statName = "favorite_backpack";
              itemToSlot = body.itemToSlot;
              profile.stats.attributes[statName] = itemToSlot;
              profileChanges.push({
                changeType: "statModified",
                name: statName,
                value: profile.stats.attributes[statName],
              });
              break;
            case "Pickaxe":
              statName = "favorite_pickaxe";
              itemToSlot = body.itemToSlot;
              profile.stats.attributes[statName] = itemToSlot;
              profileChanges.push({
                changeType: "statModified",
                name: statName,
                value: profile.stats.attributes[statName],
              });
              break;
            case "Glider":
              statName = "favorite_glider";
              itemToSlot = body.itemToSlot;
              profile.stats.attributes[statName] = itemToSlot;
              profileChanges.push({
                changeType: "statModified",
                name: statName,
                value: profile.stats.attributes[statName],
              });
              break;
            case "SkyDiveContrail":
              statName = "favorite_skydivecontrail";
              itemToSlot = body.itemToSlot;
              profile.stats.attributes[statName] = itemToSlot;
              profileChanges.push({
                changeType: "statModified",
                name: statName,
                value: profile.stats.attributes[statName],
              });
              break;
            case "MusicPack":
              statName = "favorite_musicpack";
              itemToSlot = body.itemToSlot;
              profile.stats.attributes[statName] = itemToSlot;
              profileChanges.push({
                changeType: "statModified",
                name: statName,
                value: profile.stats.attributes[statName],
              });
              break;
            case "LoadingScreen":
              statName = "favorite_loadingscreen";
              itemToSlot = body.itemToSlot;
              profile.stats.attributes[statName] = itemToSlot;
              profileChanges.push({
                changeType: "statModified",
                name: statName,
                value: profile.stats.attributes[statName],
              });
              break;
            case "Dance":
            case "ItemWrap":
              const bIsDance = body.slotName === "Dance";
              statName = bIsDance ? "favorite_dance" : "favorite_itemwraps";
              let arr = profile.stats.attributes[statName] || [];
              if (body.indexWithinSlot === -1) {
                arr = [];
                for (let i = 0; i < (bIsDance ? 6 : 7); ++i) {
                  arr[i] = body.itemToSlot;
                }
              } else {
                arr[body.indexWithinSlot || 0] = body.itemToSlot;
              }
              for (let i = 0; i < arr.length; ++i) {
                if (arr[i] == null) {
                  arr[i] = "";
                }
              }
              profile.stats.attributes[statName] = arr;
              profileChanges.push({
                changeType: "statModified",
                name: statName,
                value: profile.stats.attributes[statName],
              });
              break;
            default:
              break;
          }

          // Also update active locker if it exists
          let activeLoadoutId = profile.stats.attributes.last_applied_loadout;
          if (!activeLoadoutId || !profile.items[activeLoadoutId]) {
            if (Array.isArray(profile.stats.attributes.loadouts)) {
              activeLoadoutId = profile.stats.attributes.loadouts[profile.stats.attributes.active_loadout_index || 0];
            }
          }
          if (!activeLoadoutId || !profile.items[activeLoadoutId]) {
            for (const key of Object.keys(profile.items)) {
              if (profile.items[key]?.templateId?.startsWith("CosmeticLocker:")) {
                activeLoadoutId = key;
                break;
              }
            }
          }

          if (activeLoadoutId && profile.items[activeLoadoutId]?.attributes?.locker_slots_data?.slots) {
            const slots = profile.items[activeLoadoutId].attributes.locker_slots_data.slots;
            const templateId = profile.items[body.itemToSlot]?.templateId || body.itemToSlot;

            if (body.slotName === "Dance" && slots.Dance) {
              const idx = body.indexWithinSlot || 0;
              if (idx >= 0 && idx <= 5) {
                if (!Array.isArray(slots.Dance.items)) slots.Dance.items = [];
                slots.Dance.items[idx] = templateId;
              }
            } else if (body.slotName === "ItemWrap" && slots.ItemWrap) {
              const idx = body.indexWithinSlot ?? 0;
              if (idx === -1) {
                slots.ItemWrap.items = Array(7).fill(templateId);
              } else if (idx >= 0 && idx <= 6) {
                if (!Array.isArray(slots.ItemWrap.items)) slots.ItemWrap.items = [];
                slots.ItemWrap.items[idx] = templateId;
              }
            } else if (slots[body.slotName]) {
              slots[body.slotName].items = [templateId];
            }

            profileChanges.push({
              changeType: "itemAttrChanged",
              itemId: activeLoadoutId,
              attributeName: "locker_slots_data",
              attributeValue: profile.items[activeLoadoutId].attributes.locker_slots_data,
            });
          }
          let Variants = body.variantUpdates;
          if (Array.isArray(Variants)) {
            if (!profile.items[itemToSlotID]) {
              profile.items[itemToSlotID] = { attributes: { variants: [] } };
            }
            for (let i in Variants) {
              if (typeof Variants[i] != "object") continue;
              if (!Variants[i].channel) continue;
              if (!Variants[i].active) continue;

              let index = profile.items[
                itemToSlotID
              ].attributes.variants.findIndex(
                (x: any) => x.channel == Variants[i].channel
              );

              if (index === -1) {
                profile.items[itemToSlotID].attributes.variants.push({
                  channel: Variants[i].channel,
                  active: Variants[i].active,
                  owned: Variants[i].owned || [],
                });
              } else {
                profile.items[itemToSlotID].attributes.variants[index].active =
                  Variants[i].active;
              }
            }

            profileChanges.push({
              changeType: "itemAttrChanged",
              itemId: itemToSlotID,
              attributeName: "variants",
              attributeValue: profile.items[itemToSlotID].attributes.variants,
            });
          }
          profile.rvn += 1;
          profile.commandRevision += 1;
          break;
        case "SetCosmeticLockerSlot": // br locker 2
          if (body.category && body.lockerItem && body.itemToSlot) {
            let itemToSlot = body.itemToSlot;
            let itemToSlotID = "";

            if (body.itemToSlot) {
              for (let itemId in profile.items) {
                if (profile.items[itemId]?.templateId?.toLowerCase() == body.itemToSlot.toLowerCase()) {
                  itemToSlotID = itemId;
                  break;
                }
              }
            }

            let Variants = body.variantUpdates;
            if (Array.isArray(Variants) && itemToSlotID) {
              if (!profile.items[itemToSlotID]) {
                profile.items[itemToSlotID] = { attributes: { variants: [] } };
              }

              for (let i in Variants) {
                if (typeof Variants[i] != "object") continue;
                if (!Variants[i].channel) continue;
                if (!Variants[i].active) continue;

                if (profile.items[itemToSlotID]) {
                  let item = profile.items[itemToSlotID];
                  if (!item.attributes.variants) item.attributes.variants = [];

                  let index = item.attributes.variants.findIndex(
                    (x: any) => x.channel == Variants[i].channel
                  );

                  if (index == -1) {
                    item.attributes.variants.push({
                      channel: Variants[i].channel,
                      active: Variants[i].active,
                      owned: Variants[i].owned || []
                    });
                  } else {
                    item.attributes.variants[index].active = Variants[i].active;
                  }
                }
              }

              profileChanges.push({
                changeType: "itemAttrChanged",
                itemId: itemToSlotID,
                attributeName: "variants",
                attributeValue: profile.items[itemToSlotID] ? profile.items[itemToSlotID].attributes.variants : [],
              });
            }

            switch (body.category) {
              case "Character":
                profile.items[
                  body.lockerItem
                ].attributes.locker_slots_data.slots.Character.items = [
                    itemToSlot,
                  ];
                profile.stats.attributes.favorite_character = itemToSlotID || itemToSlot;
                break;
              case "Backpack":
                profile.items[
                  body.lockerItem
                ].attributes.locker_slots_data.slots.Backpack.items = [
                    itemToSlot,
                  ];
                profile.stats.attributes.favorite_backpack = itemToSlotID || itemToSlot;
                break;
              case "Pickaxe":
                profile.items[
                  body.lockerItem
                ].attributes.locker_slots_data.slots.Pickaxe.items = [
                    itemToSlot,
                  ];
                profile.stats.attributes.favorite_pickaxe = itemToSlotID || itemToSlot;
                break;
              case "Glider":
                profile.items[
                  body.lockerItem
                ].attributes.locker_slots_data.slots.Glider.items = [
                    itemToSlot,
                  ];
                profile.stats.attributes.favorite_glider = itemToSlotID || itemToSlot;
                break;
              case "SkyDiveContrail":
                profile.items[
                  body.lockerItem
                ].attributes.locker_slots_data.slots.SkyDiveContrail.items = [
                    itemToSlot,
                  ];
                profile.stats.attributes.favorite_skydivecontrail = itemToSlotID || itemToSlot;
                break;
              case "MusicPack":
                profile.items[
                  body.lockerItem
                ].attributes.locker_slots_data.slots.MusicPack.items = [
                    itemToSlot,
                  ];
                profile.stats.attributes.favorite_musicpack = itemToSlotID || itemToSlot;
                break;
              case "LoadingScreen":
                profile.items[
                  body.lockerItem
                ].attributes.locker_slots_data.slots.LoadingScreen.items = [
                    itemToSlot,
                  ];
                profile.stats.attributes.favorite_loadingscreen = itemToSlotID || itemToSlot;
                break;
              case "Dance":
                const indexWithinSlot = body.slotIndex || 0;
                if (indexWithinSlot >= 0 && indexWithinSlot <= 5) {
                  profile.items[
                    body.lockerItem
                  ].attributes.locker_slots_data.slots.Dance.items[
                    indexWithinSlot
                  ] = itemToSlot;

                  if (!profile.stats.attributes.favorite_dance) profile.stats.attributes.favorite_dance = [];
                  profile.stats.attributes.favorite_dance[indexWithinSlot] = itemToSlotID || itemToSlot;
                }
                break;
              case "ItemWrap":
                const indexWithinWrap = body.slotIndex || 0;
                if (indexWithinWrap >= 0) {
                  if (indexWithinWrap <= 7) {
                    profile.items[
                      body.lockerItem
                    ].attributes.locker_slots_data.slots.ItemWrap.items[
                      indexWithinWrap
                    ] = itemToSlot;

                    if (!profile.stats.attributes.favorite_itemwraps) profile.stats.attributes.favorite_itemwraps = [];
                    profile.stats.attributes.favorite_itemwraps[indexWithinWrap] = itemToSlotID || itemToSlot;
                  } else if (indexWithinWrap == -1) {
                    for (let i = 0; i < 7; i++) {
                      profile.items[
                        body.lockerItem
                      ].attributes.locker_slots_data.slots.ItemWrap.items[i] = itemToSlot;

                      if (!profile.stats.attributes.favorite_itemwraps) profile.stats.attributes.favorite_itemwraps = [];
                      profile.stats.attributes.favorite_itemwraps[i] = itemToSlotID || itemToSlot;
                    }
                  }
                }
                break;
              default:
                break;
            }

            profile.rvn += 1;
            profile.commandRevision += 1;

            profileChanges.push({
              changeType: "itemAttrChanged",
              itemId: body.lockerItem,
              attributeName: "locker_slots_data",
              attributeValue:
                profile.items[body.lockerItem].attributes.locker_slots_data,
            });
          }
          break;
        case "ClaimMfaEnabled":
          break;
        case "PutModularCosmeticLoadout": // br locker 3
          const { loadoutType, presetId, loadoutData } = await c.req.json();
          if (!profile.stats.attributes.hasOwnProperty("loadout_presets")) {
            profile.stats.attributes.loadout_presets = {};

            profileChanges.push({
              changeType: "statModified",
              name: "loadout_presets",
              value: {},
            });
          }

          if (
            !profile.stats.attributes.loadout_presets.hasOwnProperty(
              loadoutType
            )
          ) {
            const newLoadout = uuidv4();

            profile.items[newLoadout] = {
              templateId: loadoutType,
              attributes: {},
              quantity: 1,
            };

            profileChanges.push({
              changeType: "itemAdded",
              itemId: newLoadout,
              item: profile.items[newLoadout],
            });

            profile.stats.attributes.loadout_presets[loadoutType] = {
              [presetId]: newLoadout,
            };

            profileChanges.push({
              changeType: "statModified",
              name: "loadout_presets",
              value: profile.stats.attributes.loadout_presets,
            });
          }

          const loadoutID =
            profile.stats.attributes.loadout_presets[loadoutType][presetId];
          if (profile.items[loadoutID]) {
            profile.items[loadoutID].attributes = JSON.parse(loadoutData);

            profileChanges.push({
              changeType: "itemAttrChanged",
              itemId: loadoutID,
              attributeName: "slots",
              attributeValue: profile.items[loadoutID].attributes.slots,
            });
          }
          break;
        case "MarkItemSeen":
          if (Array.isArray(body.itemIds)) {
            for (const itemId of body.itemIds) {
              if (profile.items[itemId]) {
                profile.items[itemId].attributes = profile.items[itemId].attributes || {};
                profile.items[itemId].attributes.item_seen = true;
                profileChanges.push({
                  changeType: "itemAttrChanged",
                  itemId: itemId,
                  attributeName: "item_seen",
                  attributeValue: true,
                });
              }
            }
            profile.rvn = (profile.rvn || 0) + 1;
            profile.commandRevision = (profile.commandRevision || 0) + 1;
          }
          break;
        case "SetItemFavoriteStatusBatch":
          if (Array.isArray(body.itemIds) && Array.isArray(body.itemFavStatus)) {
            for (let i = 0; i < body.itemIds.length; i++) {
              const itemId = body.itemIds[i];
              const fav = body.itemFavStatus[i];
              if (profile.items[itemId] && typeof fav === "boolean") {
                profile.items[itemId].attributes = profile.items[itemId].attributes || {};
                profile.items[itemId].attributes.favorite = fav;
                profileChanges.push({
                  changeType: "itemAttrChanged",
                  itemId: itemId,
                  attributeName: "favorite",
                  attributeValue: fav,
                });
              }
            }
            profile.rvn = (profile.rvn || 0) + 1;
            profile.commandRevision = (profile.commandRevision || 0) + 1;
          }
          break;
        case "SetItemFavoriteStatus":
          {
            const targetItemId = body.targetItemId || body.itemId;
            const bFavorite = typeof body.bFavorite === "boolean" ? body.bFavorite : false;
            if (targetItemId && profile.items[targetItemId]) {
              profile.items[targetItemId].attributes = profile.items[targetItemId].attributes || {};
              profile.items[targetItemId].attributes.favorite = bFavorite;
              profileChanges.push({
                changeType: "itemAttrChanged",
                itemId: targetItemId,
                attributeName: "favorite",
                attributeValue: bFavorite,
              });
              profile.rvn = (profile.rvn || 0) + 1;
              profile.commandRevision = (profile.commandRevision || 0) + 1;
            }
          }
          break;
        case "SetItemArchivedStatusBatch":
          if (Array.isArray(body.itemIds)) {
            const isArchived = typeof body.archived === "boolean" ? body.archived : (typeof body.bArchived === "boolean" ? body.bArchived : false);
            for (let i = 0; i < body.itemIds.length; i++) {
              const itemId = body.itemIds[i];
              const status = Array.isArray(body.archivedStatus) && typeof body.archivedStatus[i] === "boolean"
                ? body.archivedStatus[i]
                : isArchived;
              if (profile.items[itemId]) {
                profile.items[itemId].attributes = profile.items[itemId].attributes || {};
                profile.items[itemId].attributes.archived = status;
                profileChanges.push({
                  changeType: "itemAttrChanged",
                  itemId: itemId,
                  attributeName: "archived",
                  attributeValue: status,
                });
              }
            }
            profile.rvn = (profile.rvn || 0) + 1;
            profile.commandRevision = (profile.commandRevision || 0) + 1;
          }
          break;
        case "UnlockRewardNode":
          WinterfestService.getInstance().handleUnlockRewardNode({
            body,
            profile,
            profileChanges,
            MultiUpdate,
            accountProfilesDir,
            ver,
          });
          break;
        case "RemoveGiftBox":
          {
            const giftBoxItemId = body.giftBoxItemId || body.giftBoxId;
            let giftBoxItemIds: string[] = [];
            if (Array.isArray(body.giftBoxItemIds)) {
              giftBoxItemIds = body.giftBoxItemIds;
            } else if (Array.isArray(body.itemIds)) {
              giftBoxItemIds = body.itemIds;
            } else if (typeof giftBoxItemId === "string") {
              giftBoxItemIds = [giftBoxItemId];
            }

            let statChanged = false;

            for (const id of giftBoxItemIds) {
              if (typeof id !== "string") continue;
              if (profile.items && profile.items[id]) {
                delete profile.items[id];
                profileChanges.push({
                  changeType: "itemRemoved",
                  itemId: id,
                });
                statChanged = true;
              }
            }

            // Also check other profile (if current is athena, check common_core; if current is common_core, check athena)
            const otherProfileId = profileId === "athena" ? "common_core" : "athena";
            const otherProfilePath = path.join(accountProfilesDir, `profile_${otherProfileId}.json`);
            if (fs.existsSync(otherProfilePath)) {
              try {
                const otherProfile = JSON.parse(fs.readFileSync(otherProfilePath, "utf-8"));
                let otherModified = false;
                const otherChanges: any[] = [];

                for (const id of giftBoxItemIds) {
                  if (typeof id !== "string") continue;
                  if (otherProfile.items && otherProfile.items[id]) {
                    delete otherProfile.items[id];
                    otherChanges.push({
                      changeType: "itemRemoved",
                      itemId: id,
                    });
                    otherModified = true;
                  }
                }

                if (otherModified) {
                  otherProfile.rvn = (otherProfile.rvn || 0) + 1;
                  otherProfile.commandRevision = (otherProfile.commandRevision || 0) + 1;
                  fs.writeFileSync(otherProfilePath, JSON.stringify(otherProfile, null, 2));

                  MultiUpdate.push({
                    profileRevision: otherProfile.rvn || 0,
                    profileId: otherProfileId,
                    profileChangesBaseRevision: (otherProfile.rvn || 1) - 1,
                    profileChanges: otherChanges,
                    profileCommandRevision: otherProfile.commandRevision || 0,
                  });
                }
              } catch (err) {}
            }

            if (statChanged) {
              profile.rvn = (profile.rvn || 0) + 1;
              profile.commandRevision = (profile.commandRevision || 0) + 1;
            }
          }
          break;
        case "BulkEquipBattleRoyaleCustomization":
          break;
        default:
          break;
      }

      profileChanges.push({
        changeType: "fullProfileUpdate",
        profile: profile,
      });

      fs.writeFileSync(profilePath, JSON.stringify(profile, null, 2));

      const response = {
        profileRevision: profile ? profile.rvn || 0 : 0,
        profileId: query.profileId,
        profileChangesBaseRevision: BaseRevision,
        profileChanges: profileChanges,
        notifications: Notifications,
        profileCommandRevision: profile ? profile.commandRevision || 0 : 0,
        serverTime: new Date().toISOString(),
        multiUpdate: MultiUpdate,
        responseVersion: 1,
      };

      userpath.add(profileId);

      return c.json(response);
    }
  );
}
