import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { v4 as uuidv4 } from "uuid";

interface ShopConfigItem {
  itemGrants: string[];
  price: number;
}

interface ShopConfig {
  [key: string]: ShopConfigItem;
}

interface CatalogEntry {
  offerId: string;
  offerType: string;
  devName: string;
  itemGrants: Array<{
    templateId: string;
    quantity: number;
  }>;
  requirements: Array<{
    requirementType: string;
    requiredId: string;
    minQuantity: number;
  }>;
  categories: string[];
  metaInfo: Array<{
    key: string;
    value: string;
  }>;
  meta: {
    SectionId: string;
    TileSize: string;
  };
  giftInfo: {
    bIsEnabled: boolean;
    forcedGiftBoxTemplateId: string;
    purchaseRequirements: Array<{
      requirementType: string;
      requiredId: string;
      minQuantity: number;
    }>;
    giftRecordIds: string[];
  };
  prices: Array<{
    currencySubType: string;
    currencyType: string;
    dynamicRegularPrice: number;
    saleExpiration: string;
    basePrice: number;
    regularPrice: number;
    finalPrice: number;
  }>;
  bannerOverride: string;
  displayAssetPath: string;
  NewDisplayAssetPath: string;
  refundable: boolean;
  title: string;
  description: string;
  shortDescription: string;
  appStoreId: string[];
  fulfillmentIds: string[];
  dailyLimit: number;
  weeklyLimit: number;
  monthlyLimit: number;
  sortPriority: number;
  catalogGroupPriority: number;
  filterWeight: number;
}

export class ShopGenerator {
  private configPath: string;

  constructor() {
    this.configPath = path.join(__dirname, "..", "..", "..", "..", "static", "shop", "shop-config.json");
  }

  /**
   * Charge la configuration simplifiée du shop
   */
  loadConfig(): ShopConfig {
    if (!fs.existsSync(this.configPath)) {
      console.warn("⚠️  shop-config.json non trouvé, utilisation de la config par défaut");
      return {};
    }

    const content = fs.readFileSync(this.configPath, "utf-8");
    const config = JSON.parse(content);

    // Remove comment keys
    Object.keys(config).forEach(key => {
      if (key.startsWith("//")) {
        delete config[key];
      }
    });

    return config;
  }

  /**
   * Crée une entrée de catalogue à partir d'un item de config
   */
  private createCatalogEntry(
    itemId: string,
    itemGrants: string[],
    price: number,
    section: "Daily" | "Featured",
    tileSize: "Small" | "Normal" | "DoubleWide" = "Small"
  ): CatalogEntry {
    const templateId = itemGrants[0]; // Premier item de la liste
    const hex = crypto.createHash("md5").update(`${section}_${itemId}_${templateId}`).digest("hex");
    const offerId = `:/${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;

    return {
      offerId,
      offerType: "StaticPrice",
      devName: `[VIRTUAL] 1x ${templateId} for ${price} MtxCurrency`,
      itemGrants: itemGrants.map(grant => ({
        templateId: grant,
        quantity: 1
      })),
      requirements: [
        {
          requirementType: "DenyOnItemOwnership",
          requiredId: templateId,
          minQuantity: 1
        }
      ],
      categories: [],
      metaInfo: [
        {
          key: "TileSize",
          value: tileSize
        },
        {
          key: "SectionId",
          value: section
        }
      ],
      meta: {
        SectionId: section,
        TileSize: tileSize
      },
      giftInfo: {
        bIsEnabled: true,
        forcedGiftBoxTemplateId: "",
        purchaseRequirements: [
          {
            requirementType: "DenyOnItemOwnership",
            requiredId: templateId,
            minQuantity: 1
          }
        ],
        giftRecordIds: []
      },
      prices: [
        {
          currencySubType: "Currency",
          currencyType: "MtxCurrency",
          dynamicRegularPrice: -1,
          saleExpiration: "9999-12-31T23:59:59.999Z",
          basePrice: price,
          regularPrice: price,
          finalPrice: price
        }
      ],
      bannerOverride: "",
      displayAssetPath: "",
      NewDisplayAssetPath: "",
      refundable: true,
      title: "",
      description: "",
      shortDescription: "",
      appStoreId: [],
      fulfillmentIds: [],
      dailyLimit: -1,
      weeklyLimit: -1,
      monthlyLimit: -1,
      sortPriority: 0,
      catalogGroupPriority: 0,
      filterWeight: 0
    };
  }

  private getNextResetTime(): string {
    const now = new Date();
    const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0));
    return next.toISOString();
  }

  /**
   * Génère le fichier de boutique complet
   */
  generateShop(expiration?: string): any {
    const config = this.loadConfig();
    const dailyEntries: CatalogEntry[] = [];
    const featuredEntries: CatalogEntry[] = [];

    // Parse all daily items (daily1-N)
    let i = 1;
    while (config[`daily${i}`]) {
      const item = config[`daily${i}`];
      if (!item.itemGrants.some((id: string) => id.includes("TBD"))) {
        dailyEntries.push(
          this.createCatalogEntry(`daily${i}`, item.itemGrants, item.price, "Daily", "Small")
        );
      }
      i++;
    }

    // Parse all featured items (featured1-N)
    i = 1;
    while (config[`featured${i}`]) {
      const item = config[`featured${i}`];
      if (!item.itemGrants.some((id: string) => id.includes("TBD"))) {
        featuredEntries.push(
          this.createCatalogEntry(`featured${i}`, item.itemGrants, item.price, "Featured", "Normal")
        );
      }
      i++;
    }

    // Parse all packs (pack1-N) → Featured as bundles
    i = 1;
    while (config[`pack${i}`]) {
      const item = config[`pack${i}`];
      if (!item.itemGrants.some((id: string) => id.includes("TBD"))) {
        featuredEntries.push(
          this.createCatalogEntry(`pack${i}`, item.itemGrants, item.price, "Featured", "DoubleWide")
        );
      }
      i++;
    }

    const resetExpiration = expiration || this.getNextResetTime();

    return {
      refreshIntervalHrs: 24,
      dailyPurchaseHrs: 24,
      expiration: resetExpiration,
      storefronts: [
        {
          name: "BRDailyStorefront",
          catalogEntries: dailyEntries
        },
        {
          name: "BRWeeklyStorefront",
          catalogEntries: featuredEntries
        }
      ]
    };
  }

  /**
   * Sauvegarde le shop généré dans les fichiers v1/v2/v3
   */
  saveGeneratedShop(expiration?: string) {
    const shop = this.generateShop(expiration);
    const shopDir = path.join(__dirname, "..", "..", "..", "..", "static", "shop");

    // Sauvegarder dans v1, v2, v3 pour compatibilité
    ["v1.json", "v2.json", "v3.json"].forEach(filename => {
      const filepath = path.join(shopDir, filename);
      fs.writeFileSync(filepath, JSON.stringify(shop, null, 2));
    });

    console.log("✅ Boutique générée et sauvegardée dans v1.json, v2.json, v3.json");
  }
}

export default ShopGenerator;
