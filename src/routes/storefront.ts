import app from "..";
import getVersion from "../shared/utils/version";
import { Vyne } from "../shared/constants/errors";
import { ShopGenerator } from "../core/services/shop/shop-generator";
import BattlePassService from "../core/services/battlepass/battlepass-service";
import VbucksStoreService from "../core/services/vbucks/vbucks-store-service";
import jwt from "jsonwebtoken";
import type { Hono } from "hono";

const keychain = await Bun.file("static/shop/keychain.json").json();
const shopGenerator = new ShopGenerator();
const bpService = BattlePassService.getInstance();
const vbucksStore = VbucksStoreService.getInstance();

export default function (app: Hono) {
  app.get("/fortnite/api/storefront/v2/keychain", async (c) => {
    return c.json(keychain);
  });

  const handleBulkOffers = async (c: any) => {
    const rawIp = (c.req.header("x-forwarded-for") || c.req.header("x-real-ip") || "127.0.0.1").replace(/^::ffff:/, "");
    const url = new URL(c.req.url);
    const queryIds = [...url.searchParams.getAll("id"), ...url.searchParams.getAll("offerId")];

    let bodyIds: string[] = [];
    if (c.req.method === "POST") {
      const body = await c.req.json().catch(() => ({}));
      bodyIds = [
        ...(Array.isArray(body?.ids) ? body.ids : []),
        ...(Array.isArray(body?.offerIds) ? body.offerIds : []),
        ...(typeof body?.id === "string" ? [body.id] : []),
        ...(typeof body?.offerId === "string" ? [body.offerId] : []),
      ];
    }

    const ids = [...queryIds, ...bodyIds].filter((x) => typeof x === "string");

    const authHeader = c.req.header("authorization") || "";
    if (authHeader.startsWith("bearer ") || authHeader.startsWith("Bearer ")) {
      try {
        const token = authHeader.replace(/^[Bb]earer (eg1~)?/, "");
        const decoded: any = jwt.decode(token);
        if (decoded?.email) vbucksStore.noteVisitor(rawIp, decoded.email);
      } catch {}
    }

    return c.json(vbucksStore.bulkOffers(ids));
  };

  app.get("/catalog/api/shared/bulk/offers", handleBulkOffers);
  app.post("/catalog/api/shared/bulk/offers", handleBulkOffers);
  app.post("/catalog/api/shared/namespace/:namespace/bulk/offers", handleBulkOffers);

  // Price engine fallback - returns 404 so client uses catalog prices
  app.post("/priceengine/api/shared/offers/price", async (c) => {
    const rawIp = (c.req.header("x-forwarded-for") || c.req.header("x-real-ip") || "127.0.0.1").replace(/^::ffff:/, "");
    const authHeader = c.req.header("authorization") || "";
    if (authHeader.startsWith("bearer ") || authHeader.startsWith("Bearer ")) {
      try {
        const token = authHeader.replace(/^[Bb]earer (eg1~)?/, "");
        const decoded: any = jwt.decode(token);
        if (decoded?.email) vbucksStore.noteVisitor(rawIp, decoded.email);
      } catch {}
    }
    return c.text("Not found", 404);
  });

  app.get("/fortnite/api/storeaccess/v1/request_access/:accountId", async (c) => {
    return c.json([]);
  });

  app.get("/affiliate/api/public/affiliates/slug/:affiliateName", async (c) => {
    const affiliateName = c.req.param("affiliateName");
    return c.json({
      id: "aabbccddeeff11223344556677889900",
      slug: affiliateName,
      displayName: affiliateName,
      status: "ACTIVE",
      verified: true,
    });
  });

  app.get("/fortnite/api/storefront/v2/catalog", async (c) => {
    const useragent: any = c.req.header("user-agent");
    if (!useragent) return c.json(Vyne.internal.invalidUserAgent);

    const ver = getVersion(c);
    const shop = shopGenerator.generateShop();

    // Track store visitor for checkout page account selection
    const rawIp = (c.req.header("x-forwarded-for") || c.req.header("x-real-ip") || "127.0.0.1").replace(/^::ffff:/, "");
    const authHeader = c.req.header("authorization") || "";
    if (authHeader.startsWith("bearer ") || authHeader.startsWith("Bearer ")) {
      try {
        const token = authHeader.replace(/^[Bb]earer (eg1~)?/, "");
        const decoded: any = jwt.decode(token);
        if (decoded?.email) vbucksStore.noteVisitor(rawIp, decoded.email);
      } catch {}
    }

    // Include Battle Pass storefronts for Season 2 to Season 33
    const seasonStorefronts = bpService.getSeasonStorefronts();
    const currentSeasonStorefronts = bpService.getCatalogStorefronts(ver.season);

    // If season is known, ensure BRSeason{season} and BRSeasonStorefront are present
    const storefrontsMap = new Map<string, any>();
    for (const sf of shop.storefronts || []) {
      storefrontsMap.set(sf.name, sf);
    }
    for (const sf of seasonStorefronts) {
      if (!storefrontsMap.has(sf.name)) {
        storefrontsMap.set(sf.name, sf);
      }
    }
    // Apply current season storefronts with giftInfo enabled for Battle Pass gifting
    for (const sf of currentSeasonStorefronts) {
      storefrontsMap.set(sf.name, sf);
    }

    // Add V-Bucks STORE tab storefront (CurrencyStorefront)
    storefrontsMap.set("CurrencyStorefront", {
      name: "CurrencyStorefront",
      catalogEntries: vbucksStore.catalogEntries(),
    });

    shop.storefronts = Array.from(storefrontsMap.values());

    return c.json(shop);
  });

  // Gift eligibility check endpoint
  app.get(
    "/fortnite/api/storefront/v2/gift/check_eligibility/recipient/:recipientId/offer/:offerId",
    async (c) => {
      const recipientId = c.req.param("recipientId");
      const offerId = c.req.param("offerId");
      const ver = getVersion(c);

      // Find offer in shop or battlepass storefronts
      let findOfferId: any = bpService.findOffer(offerId, ver.season);
      if (!findOfferId) {
        const shop = shopGenerator.generateShop();
        for (const sf of shop.storefronts) {
          const entry = sf.catalogEntries.find((e: any) => e.offerId === offerId);
          if (entry) {
            findOfferId = { name: sf.name, offerId: entry, season: ver.season };
            break;
          }
        }
      }

      if (!findOfferId) {
        return c.json(
          {
            errorCode: "errors.com.epicgames.fortnite.id_invalid",
            errorMessage: `Offer ID (id: "${offerId}") not found`,
            numericErrorCode: 16027,
            originatingService: "Fortnite",
            intent: "prod",
          },
          400
        );
      }

      // Check recipient profiles
      try {
        const recipientAthena = bpService.getAccountProfile(recipientId, "athena");
        const recipientCommonCore = bpService.getAccountProfile(
          recipientId,
          "common_core"
        );

        if (
          recipientCommonCore.stats?.attributes?.allowed_to_receive_gifts === false
        ) {
          return c.json(
            {
              errorCode: "errors.com.epicgames.user.gift_disabled",
              errorMessage: `User ${recipientId} has disabled receiving gifts.`,
              numericErrorCode: 28004,
              originatingService: "Fortnite",
              intent: "prod",
            },
            403
          );
        }

        // Check if Battle Pass offer
        const season = findOfferId.season || ver.season;
        const bpData = bpService.getBattlePassData(season);
        const isBPOffer =
          bpData &&
          (offerId === bpData.battlePassOfferId ||
            offerId === bpData.battleBundleOfferId);

        if (isBPOffer) {
          if (recipientAthena.stats?.attributes?.book_purchased) {
            return c.json(
              {
                errorCode:
                  "errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed",
                errorMessage: `User ${recipientId} already owns the Battle Pass.`,
                numericErrorCode: 28004,
                originatingService: "Fortnite",
                intent: "prod",
              },
              403
            );
          }
        } else if (findOfferId.offerId.itemGrants) {
          // Normal shop item check
          for (const grant of findOfferId.offerId.itemGrants) {
            for (const key in recipientAthena.items || {}) {
              if (
                recipientAthena.items[key]?.templateId?.toLowerCase() ===
                grant.templateId.toLowerCase()
              ) {
                return c.json(
                  {
                    errorCode:
                      "errors.com.epicgames.modules.gamesubcatalog.purchase_not_allowed",
                    errorMessage: `Could not purchase catalog offer ${findOfferId.offerId.devName}, item ${grant.templateId}`,
                    numericErrorCode: 28004,
                    originatingService: "Fortnite",
                    intent: "prod",
                  },
                  403
                );
              }
            }
          }
        }

        return c.json({
          price: findOfferId.offerId.prices[0],
          items: findOfferId.offerId.itemGrants || [],
        });
      } catch (e: any) {
        return c.json(
          {
            errorCode: "errors.com.epicgames.account.account_not_found",
            errorMessage: `User ${recipientId} not found`,
            numericErrorCode: 18007,
            originatingService: "Fortnite",
            intent: "prod",
          },
          404
        );
      }
    }
  );
}
