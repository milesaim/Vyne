import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export interface VbucksPack {
  key: string;
  vbucks: number;
  bonus: number;
  cents: number;
  devName: string;
  iconSize: "Small" | "Large";
  epicOfferId: string;
  catalogOfferId: string;
  title: string;
}

const PACK_DEFS = [
  { key: "small", vbucks: 1000, bonus: 0, cents: 999, devName: "Small Currency Pack", iconSize: "Small" as const },
  { key: "medium", vbucks: 2800, bonus: 300, cents: 2499, devName: "Medium Currency Pack", iconSize: "Small" as const },
  { key: "large", vbucks: 7500, bonus: 1500, cents: 5999, devName: "Large Currency Pack", iconSize: "Large" as const },
  { key: "jumbo", vbucks: 13500, bonus: 3500, cents: 9999, devName: "Jumbo Currency Pack", iconSize: "Large" as const },
];

const APP_STORE_SLOTS = 12;
const IDENTITY_TTL_MS = 15 * 60 * 1000;

function sha256Hex(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}

function hexId(): string {
  return crypto.randomBytes(16).toString("hex");
}

function fmt(n: number): string {
  return n.toLocaleString("en-US");
}

const cleanIp = (ip: string) => String(ip || "").replace(/^::ffff:/, "");

export class VbucksStoreService {
  private static instance: VbucksStoreService;
  private packs: VbucksPack[];
  private profilesDir: string;
  private recentByIp: Map<string, Map<string, number>> = new Map();

  private constructor() {
    this.profilesDir = path.join(__dirname, "..", "..", "..", "..", "static", "profiles");

    this.packs = PACK_DEFS.map((p) => {
      const epicOfferId = sha256Hex(`nexa-epic-offer:${p.key}`).slice(0, 32);
      const catalogOfferId = sha256Hex(`nexa-catalog-offer:${p.key}`).slice(0, 32).toUpperCase();
      return {
        ...p,
        epicOfferId,
        catalogOfferId,
        title: `${fmt(p.vbucks)} V-Bucks`,
      };
    });
  }

  public static getInstance(): VbucksStoreService {
    if (!VbucksStoreService.instance) {
      VbucksStoreService.instance = new VbucksStoreService();
    }
    return VbucksStoreService.instance;
  }

  public getPacks(): VbucksPack[] {
    return this.packs;
  }

  public findPack(id: string): VbucksPack | undefined {
    const trimmed = String(id || "").trim();
    return this.packs.find(
      (p) => p.epicOfferId === trimmed || p.catalogOfferId === trimmed || p.key === trimmed
    );
  }

  public noteVisitor(rawIp: string, accountId: string) {
    if (!accountId) return;
    const ip = cleanIp(rawIp);
    if (!this.recentByIp.has(ip)) {
      this.recentByIp.set(ip, new Map());
    }
    this.recentByIp.get(ip)!.set(accountId, Date.now());
  }

  public getCandidates(rawIp: string): Array<{ id: string; displayName: string }> {
    const now = Date.now();
    const ip = cleanIp(rawIp);
    const seen = this.recentByIp.get(ip) || new Map();
    const candidates: Array<{ id: string; displayName: string }> = [];

    const activeIds = [...seen]
      .filter(([, t]) => now - t < IDENTITY_TTL_MS)
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => id);

    for (const id of activeIds) {
      candidates.push({ id, displayName: id });
    }

    // If no recent by IP or we need fallback, list existing account folders
    if (candidates.length === 0 && fs.existsSync(this.profilesDir)) {
      try {
        const dirs = fs
          .readdirSync(this.profilesDir, { withFileTypes: true })
          .filter((d) => d.isDirectory())
          .map((d) => d.name);
        for (const d of dirs) {
          candidates.push({ id: d, displayName: d });
        }
      } catch {}
    }

    if (candidates.length === 0) {
      candidates.push({ id: "vyne", displayName: "vyne" });
    }

    return candidates;
  }

  public catalogEntries(): any[] {
    return this.packs.map((p, i) => {
      const appStoreId = Array.from({ length: APP_STORE_SLOTS }, () => "");
      appStoreId[1] = p.epicOfferId;

      return {
        offerId: p.catalogOfferId,
        devName: p.devName,
        offerType: "StaticPrice",
        prices: [
          {
            currencyType: "RealMoney",
            currencySubType: "",
            regularPrice: p.cents,
            finalPrice: p.cents,
            saleExpiration: "9999-12-31T23:59:59.999Z",
            basePrice: p.cents,
          },
        ],
        categories: [],
        dailyLimit: -1,
        weeklyLimit: -1,
        monthlyLimit: -1,
        refundable: false,
        appStoreId,
        requirements: [],
        metaInfo: [
          { key: "MtxQuantity", value: String(p.vbucks) },
          { key: "MtxBonus", value: String(p.bonus) },
          { key: "IconSize", value: p.iconSize },
        ],
        catalogGroup: "",
        catalogGroupPriority: 0,
        sortPriority: -i,
        title: p.title,
        shortDescription: "",
        description: `Get ${fmt(p.vbucks)} V-Bucks to spend in Battle Royale.`,
        displayAssetPath: `/Game/Catalog/DisplayAssets/DA_MtxPack${p.vbucks}.DA_MtxPack${p.vbucks}`,
        itemGrants: [],
      };
    });
  }

  public bulkOffers(ids: string[]): Record<string, any> {
    const out: Record<string, any> = {};
    const now = "2017-07-25T00:00:00.000Z";

    for (const id of ids) {
      const p = this.packs.find((x) => x.epicOfferId === id || x.catalogOfferId === id || x.key === id);
      if (!p) continue;

      out[p.epicOfferId] = {
        id: p.epicOfferId,
        title: p.title,
        description: `${fmt(p.vbucks)} V-Bucks`,
        longDescription: `Get ${fmt(p.vbucks)} V-Bucks to spend in Battle Royale.`,
        keyImages: [],
        categories: [{ path: "currency" }],
        namespace: "fn",
        status: "ACTIVE",
        creationDate: now,
        lastModifiedDate: now,
        internalName: p.devName,
        recurrence: "ONCE",
        items: [
          {
            id: sha256Hex(`nexa-item:${p.key}`).slice(0, 32),
            title: p.title,
            description: p.title,
            namespace: "fn",
            status: "ACTIVE",
            entitlementName: `MtxPack${p.vbucks}`,
            entitlementType: "EXECUTABLE",
            itemType: "DURABLE",
          },
        ],
        currencyCode: "USD",
        currentPrice: p.cents,
        price: p.cents,
        basePrice: p.cents,
        basePriceCurrencyCode: "USD",
        recurringPrice: 0,
        freeDays: 0,
        maxBillingCycles: 0,
        seller: { id: "o-nexa", name: "Nexa" },
        viewableDate: now,
        effectiveDate: now,
        vatIncluded: true,
        isCodeRedemptionOnly: false,
        isFeatured: false,
        taxSkuId: "FN_Currency",
        merchantGroup: "FN_MKT",
        priceTier: `USD_${(p.cents / 100).toFixed(2).replace(".", "_")}`,
        urlSlug: `fortnite--${p.key}-currency-pack`,
        roleNamesToGrant: [],
        tags: [],
        purchaseLimit: -1,
        ignoreOrder: false,
        fulfillToGroup: false,
        fraudItemType: "Currency",
        shareRevenue: false,
        offerType: "OTHERS",
        unsearchable: false,
        releaseInfo: [],
        currencyDecimals: 2,
      };
    }

    return out;
  }

  public completePurchase(params: { accountId: string; offerId: string }) {
    const { accountId, offerId } = params;
    const pack = this.findPack(offerId);
    if (!pack) {
      throw new Error(`Pack not found for offer ${offerId}`);
    }

    const accountDir = path.join(this.profilesDir, accountId);
    if (!fs.existsSync(accountDir)) {
      fs.mkdirSync(accountDir, { recursive: true });
    }

    const commonCorePath = path.join(accountDir, "profile_common_core.json");
    let commonCore: any = { rvn: 0, commandRevision: 0, items: {}, stats: { attributes: {} } };
    if (fs.existsSync(commonCorePath)) {
      try {
        commonCore = JSON.parse(fs.readFileSync(commonCorePath, "utf-8"));
      } catch {}
    }
    if (!commonCore.items) commonCore.items = {};
    if (!commonCore.stats) commonCore.stats = {};
    if (!commonCore.stats.attributes) commonCore.stats.attributes = {};

    // Grant V-Bucks
    let found = false;
    let newBalance = pack.vbucks;
    for (const [key, val] of Object.entries(commonCore.items as Record<string, any>)) {
      if (val.templateId?.toLowerCase().startsWith("currency:mtx")) {
        val.quantity = (val.quantity || 0) + pack.vbucks;
        newBalance = val.quantity;
        found = true;
        break;
      }
    }

    if (!found) {
      commonCore.items["Currency:MtxPurchased"] = {
        templateId: "Currency:MtxPurchased",
        attributes: { platform: "EpicPC" },
        quantity: pack.vbucks,
      };
      newBalance = pack.vbucks;
    }

    // Mirror to profile0 if profile0 exists
    const profile0Path = path.join(accountDir, "profile_profile0.json");
    if (fs.existsSync(profile0Path)) {
      try {
        const profile0 = JSON.parse(fs.readFileSync(profile0Path, "utf-8"));
        if (profile0 && profile0.items) {
          for (const [key, val] of Object.entries(profile0.items as Record<string, any>)) {
            if (val.templateId?.toLowerCase().startsWith("currency:mtx")) {
              val.quantity = newBalance;
              break;
            }
          }
          profile0.rvn = (profile0.rvn || 0) + 1;
          profile0.commandRevision = (profile0.commandRevision || 0) + 1;
          fs.writeFileSync(profile0Path, JSON.stringify(profile0, null, 2));
        }
      } catch {}
    }

    const transactionId = `NEXA-${hexId().toUpperCase()}`;
    const iap = JSON.parse(JSON.stringify(commonCore.stats.attributes.in_app_purchases || {}));
    iap.receipts = [...(iap.receipts || []), `EPIC:${transactionId}`];
    iap.fulfillmentCounts = {
      ...(iap.fulfillmentCounts || {}),
      [pack.epicOfferId]: (iap.fulfillmentCounts?.[pack.epicOfferId] || 0) + 1,
    };
    commonCore.stats.attributes.in_app_purchases = iap;

    commonCore.rvn = (commonCore.rvn || 0) + 1;
    commonCore.commandRevision = (commonCore.commandRevision || 0) + 1;
    commonCore.updated = new Date().toISOString();

    fs.writeFileSync(commonCorePath, JSON.stringify(commonCore, null, 2));

    return {
      transactionId,
      balance: newBalance,
      pack: { title: pack.title, vbucks: pack.vbucks },
      receipt: {
        offers: [
          {
            offerNamespace: "fn",
            offerId: pack.epicOfferId,
            quantity: 1,
            items: [
              {
                itemId: sha256Hex(`nexa-item:${pack.key}`).slice(0, 32),
                entitlementId: transactionId,
                validationInfo: transactionId,
              },
            ],
          },
        ],
        transactionState: "Purchased",
        transactionId,
      },
    };
  }

  public isFulfilled(core: any, payload: any): boolean {
    const text = JSON.stringify(payload || {});
    const known: string[] = core?.stats?.attributes?.in_app_purchases?.receipts || [];
    return known.some((r) => text.includes(r.replace(/^EPIC:/, "")));
  }
}

export default VbucksStoreService;
