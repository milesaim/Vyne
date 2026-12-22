import fs from "node:fs";
import path from "node:path";
import ConfigLoader from "../../../infrastructure/config/config-loader";
import logger from "../../../infrastructure/logger/logger";
import ShopGenerator from "./shop-generator";

interface ShopPoolItem {
  itemGrants: string[];
  price: number;
}

export class AutoRotateService {
  private static instance: AutoRotateService;
  private timer: any = null;
  private shopGenerator: ShopGenerator;
  private poolPath: string;
  private configPath: string;

  private constructor() {
    this.shopGenerator = new ShopGenerator();
    this.poolPath = path.join(__dirname, "..", "..", "..", "..", "static", "shop", "shop-pool.json");
    this.configPath = path.join(__dirname, "..", "..", "..", "..", "static", "shop", "shop-config.json");
  }

  public static getInstance(): AutoRotateService {
    if (!AutoRotateService.instance) {
      AutoRotateService.instance = new AutoRotateService();
    }
    return AutoRotateService.instance;
  }

  public init() {
    const isAutoRotateEnabled = ConfigLoader.get("Shop", "bUseAutoRotate");
    if (isAutoRotateEnabled === "false" || isAutoRotateEnabled === false) {
      logger.backend("Shop auto-rotation is disabled in config.ini");
      return;
    }

    logger.backend("Shop auto-rotation service initialized");
    this.scheduleNextRotation();
  }

  public getNextRotationDate(): Date {
    const rotateTimeStr = ConfigLoader.get("Shop", "bRotateTime") || "00:00";
    const [targetHour, targetMinute] = rotateTimeStr.split(":").map((v: string) => parseInt(v, 10) || 0);

    const now = new Date();
    // Use UTC for standard Fortnite shop reset
    const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), targetHour, targetMinute, 0, 0));

    if (now.getTime() >= next.getTime()) {
      next.setUTCDate(next.getUTCDate() + 1);
    }

    return next;
  }

  private scheduleNextRotation() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    const nextDate = this.getNextRotationDate();
    const delay = nextDate.getTime() - Date.now();

    logger.backend(`Next shop auto-rotation scheduled at ${nextDate.toISOString()} (in ${Math.round(delay / 1000 / 60)} minutes)`);

    this.timer = setTimeout(async () => {
      try {
        await this.rotateShop();
      } catch (err: any) {
        logger.error(`Error during shop auto-rotation: ${err?.message || err}`);
      }
      this.scheduleNextRotation();
    }, delay);
  }

  private pickRandom<T>(array: T[], count: number): T[] {
    const shuffled = [...array].sort(() => 0.5 - Math.random());
    return shuffled.slice(0, count);
  }

  public async rotateShop(): Promise<{ success: boolean; dailyCount: number; featuredCount: number; expiration: string }> {
    logger.backend("Rotating Item Shop...");

    if (!fs.existsSync(this.poolPath)) {
      if (fs.existsSync(this.configPath)) {
        fs.copyFileSync(this.configPath, this.poolPath);
      } else {
        throw new Error("No shop pool or config found to rotate from!");
      }
    }

    const poolRaw = JSON.parse(fs.readFileSync(this.poolPath, "utf-8"));
    delete poolRaw["//"];

    // Categorize items
    const dailyCharacters: ShopPoolItem[] = [];
    const dailyPickaxes: ShopPoolItem[] = [];
    const dailyDances: ShopPoolItem[] = [];
    const dailyWraps: ShopPoolItem[] = [];
    const otherDaily: ShopPoolItem[] = [];

    const featuredCharacters: ShopPoolItem[] = [];
    const featuredGliders: ShopPoolItem[] = [];
    const featuredPacks: ShopPoolItem[] = [];

    for (const key of Object.keys(poolRaw)) {
      const item: ShopPoolItem = poolRaw[key];
      if (!item || !Array.isArray(item.itemGrants) || item.itemGrants.length === 0) continue;

      const firstGrant = item.itemGrants[0].toLowerCase();

      if (key.startsWith("pack")) {
        featuredPacks.push(item);
      } else if (key.startsWith("featured")) {
        if (firstGrant.startsWith("athenacharacter:")) {
          featuredCharacters.push(item);
        } else if (firstGrant.startsWith("athenaglider:")) {
          featuredGliders.push(item);
        } else {
          featuredCharacters.push(item);
        }
      } else if (key.startsWith("daily")) {
        if (firstGrant.startsWith("athenacharacter:")) {
          dailyCharacters.push(item);
        } else if (firstGrant.startsWith("athenapickaxe:")) {
          dailyPickaxes.push(item);
        } else if (firstGrant.startsWith("athenadance:")) {
          dailyDances.push(item);
        } else if (firstGrant.startsWith("athenaitemwrap:")) {
          dailyWraps.push(item);
        } else {
          otherDaily.push(item);
        }
      }
    }

    const dailyLimit = parseInt(ConfigLoader.get("Shop", "bDailyItemsAmount") || "6", 10);
    const featuredLimit = parseInt(ConfigLoader.get("Shop", "bFeaturedItemsAmount") || "4", 10);

    const selectedDaily: ShopPoolItem[] = [];
    // 2 Characters
    selectedDaily.push(...this.pickRandom(dailyCharacters, 2));
    // 1 Emote
    selectedDaily.push(...this.pickRandom(dailyDances, 1));
    // 1 Pickaxe
    selectedDaily.push(...this.pickRandom(dailyPickaxes, 1));
    // 1 Wrap
    selectedDaily.push(...this.pickRandom(dailyWraps, 1));

    // Fill remaining daily items
    const remainingDailyPool = [
      ...dailyCharacters,
      ...dailyPickaxes,
      ...dailyDances,
      ...dailyWraps,
      ...otherDaily,
    ].filter((item) => !selectedDaily.includes(item));

    const remainingDailyNeeded = Math.max(0, dailyLimit - selectedDaily.length);
    selectedDaily.push(...this.pickRandom(remainingDailyPool, remainingDailyNeeded));

    // Featured items
    const selectedFeatured: ShopPoolItem[] = [];
    // 2 Featured Characters
    selectedFeatured.push(...this.pickRandom(featuredCharacters, 2));
    // 1 Glider
    if (featuredGliders.length > 0) {
      selectedFeatured.push(...this.pickRandom(featuredGliders, 1));
    }
    // Remainder featured characters
    const remainingFeaturedNeeded = Math.max(0, featuredLimit - selectedFeatured.length);
    const remainingFeaturedChars = featuredCharacters.filter((item) => !selectedFeatured.includes(item));
    selectedFeatured.push(...this.pickRandom(remainingFeaturedChars, remainingFeaturedNeeded));

    // 1 Pack
    const selectedPacks = this.pickRandom(featuredPacks, 1);

    // Build new shop-config.json
    const newConfig: Record<string, any> = {
      "//": `BR Item Shop Config - Rotated at ${new Date().toISOString()}`,
    };

    selectedDaily.forEach((item, index) => {
      newConfig[`daily${index + 1}`] = item;
    });

    selectedFeatured.forEach((item, index) => {
      newConfig[`featured${index + 1}`] = item;
    });

    selectedPacks.forEach((item, index) => {
      newConfig[`pack${index + 1}`] = item;
    });

    fs.writeFileSync(this.configPath, JSON.stringify(newConfig, null, 2));

    const nextReset = this.getNextRotationDate().toISOString();
    this.shopGenerator.saveGeneratedShop(nextReset);

    logger.backend(`Item shop successfully rotated! (${selectedDaily.length} daily, ${selectedFeatured.length + selectedPacks.length} featured/pack)`);

    return {
      success: true,
      dailyCount: selectedDaily.length,
      featuredCount: selectedFeatured.length + selectedPacks.length,
      expiration: nextReset,
    };
  }

  public async rotateNow() {
    return this.rotateShop();
  }
}

export default AutoRotateService;
