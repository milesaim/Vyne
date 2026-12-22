import fs from "node:fs";
import path from "node:path";
import ConfigLoader from "../../../infrastructure/config/config-loader";

export class LockerService {
  private static instance: LockerService;
  private profilesDir = path.join(__dirname, "..", "..", "..", "..", "static", "profiles");

  private constructor() {}

  public static getInstance(): LockerService {
    if (!LockerService.instance) {
      LockerService.instance = new LockerService();
    }
    return LockerService.instance;
  }

  public isFullLocker(): boolean {
    return ConfigLoader.isFullLocker();
  }

  /**
   * Build a clean default profile from an existing or template Athena profile.
   * Only keeps default pickaxe, default glider, default dance, loadout, tokens,
   * Winterfest graphs/keys, gift boxes, and shop-purchased items.
   */
  public buildDefaultAthenaProfile(base: any): any {
    const profile = JSON.parse(JSON.stringify(base));
    const defaultItems: Record<string, any> = {};

    let defaultPickaxeKey = "defaultpickaxe";
    let defaultGliderKey = "defaultglider";
    let defaultDanceKey = "eid_dancemoves";

    for (const [key, item] of Object.entries((profile.items || {}) as Record<string, any>)) {
      if (!item || !item.templateId) {
        if (key === "sandbox_loadout") {
          defaultItems[key] = item;
        }
        continue;
      }

      const templateId = item.templateId.toLowerCase();

      // Check if this is the default pickaxe
      if (templateId === "athenapickaxe:defaultpickaxe") {
        defaultPickaxeKey = key;
        defaultItems[key] = item;
        continue;
      }

      // Check if this is the default glider
      if (templateId === "athenaglider:defaultglider") {
        defaultGliderKey = key;
        defaultItems[key] = item;
        continue;
      }

      // Check if this is the default dance
      if (templateId === "athenadance:eid_dancemoves") {
        defaultDanceKey = key;
        defaultItems[key] = item;
        continue;
      }

      // Keep tokens, reward graphs, giftboxes, and anything purchased from shop or claimed in game
      if (
        key === "sandbox_loadout" ||
        templateId.startsWith("token:") ||
        templateId.startsWith("athenarewardgraph:") ||
        templateId.startsWith("athenarewardeventgraphcosmetic:") ||
        templateId.startsWith("giftbox:") ||
        item.attributes?.purchased_from_shop === true ||
        item.attributes?.earned_in_game === true
      ) {
        defaultItems[key] = item;
      }
    }

    // Ensure default pickaxe exists
    if (!defaultItems[defaultPickaxeKey]) {
      defaultItems[defaultPickaxeKey] = {
        templateId: "AthenaPickaxe:DefaultPickaxe",
        quantity: 1,
        attributes: {
          item_seen: true,
          favorite: false,
          variants: [],
        },
      };
    }

    // Ensure default glider exists
    if (!defaultItems[defaultGliderKey]) {
      defaultItems[defaultGliderKey] = {
        templateId: "AthenaGlider:DefaultGlider",
        quantity: 1,
        attributes: {
          item_seen: true,
          favorite: false,
          variants: [],
        },
      };
    }

    // Ensure default dance moves exists
    if (!defaultItems[defaultDanceKey]) {
      defaultItems[defaultDanceKey] = {
        templateId: "AthenaDance:EID_DanceMoves",
        quantity: 1,
        attributes: {
          item_seen: true,
          favorite: false,
          variants: [],
        },
      };
    }

    // Ensure sandbox_loadout exists and has clean default slots
    if (!defaultItems["sandbox_loadout"]) {
      defaultItems["sandbox_loadout"] = {
        templateId: "CosmeticLocker:cosmeticlocker_athena",
        quantity: 1,
        attributes: {},
      };
    }

    defaultItems["sandbox_loadout"].attributes = {
      use_count: 1,
      banner_icon_template: "standardbanner1",
      locker_name: "Locker",
      banner_color_template: "defaultcolor1",
      item_seen: false,
      favorite: false,
      locker_slots_data: {
        slots: {
          Pickaxe: {
            items: [defaultPickaxeKey || "AthenaPickaxe:DefaultPickaxe"],
            activeVariants: [],
          },
          Dance: {
            items: [defaultDanceKey || "AthenaDance:EID_DanceMoves", "", "", "", "", ""],
          },
          Glider: {
            items: [defaultGliderKey || "AthenaGlider:DefaultGlider"],
          },
          Character: {
            items: [""],
            activeVariants: [],
          },
          Backpack: {
            items: [""],
            activeVariants: [],
          },
          ItemWrap: {
            items: ["", "", "", "", "", "", ""],
            activeVariants: [],
          },
          LoadingScreen: {
            items: [""],
            activeVariants: [],
          },
          MusicPack: {
            items: [""],
            activeVariants: [],
          },
          SkyDiveContrail: {
            items: [""],
            activeVariants: [],
          },
        },
      },
    };

    profile.items = defaultItems;

    if (!profile.stats) profile.stats = {};
    if (!profile.stats.attributes) profile.stats.attributes = {};

    profile.stats.attributes.locker_mode = "defaults";
    profile.stats.attributes.banner_icon = "standardbanner1";
    profile.stats.attributes.banner_color = "defaultcolor1";
    profile.stats.attributes.favorite_character = "";
    profile.stats.attributes.favorite_pickaxe = defaultPickaxeKey || "AthenaPickaxe:DefaultPickaxe";
    profile.stats.attributes.favorite_glider = defaultGliderKey || "AthenaGlider:DefaultGlider";
    profile.stats.attributes.favorite_dance = [defaultDanceKey || "AthenaDance:EID_DanceMoves", "", "", "", "", ""];
    profile.stats.attributes.favorite_backpack = "";
    profile.stats.attributes.favorite_skydivecontrail = "";
    profile.stats.attributes.favorite_musicpack = "";
    profile.stats.attributes.favorite_loadingscreen = "";
    profile.stats.attributes.favorite_itemwraps = ["", "", "", "", "", "", ""];
    profile.stats.attributes.book_purchased = false;

    return profile;
  }

  /**
   * Synchronize an account's Athena profile with the bFullLocker config.
   * If config changed from true to false: switches to defaults, backing up full locker.
   * If config changed from false to true: restores full locker, preserving shop purchases.
   */
  public syncProfileLockerMode(
    accountProfilesDir: string,
    profileId: string,
    profile: any
  ): { profile: any; changed: boolean } {
    if (profileId !== "athena") {
      return { profile, changed: false };
    }

    const wantFull = this.isFullLocker();
    const itemCount = Object.keys(profile.items || {}).length;
    const currentMode =
      profile.stats?.attributes?.locker_mode || (itemCount > 200 ? "full" : "defaults");

    // Case 1: User wants defaults, but profile currently has full locker
    if (!wantFull && currentMode === "full") {
      const backupPath = path.join(accountProfilesDir, "profile_athena_full_backup.json");
      fs.writeFileSync(backupPath, JSON.stringify(profile, null, 2));

      const updated = this.buildDefaultAthenaProfile(profile);
      updated.rvn = (profile.rvn || 0) + 1;
      updated.commandRevision = (profile.commandRevision || 0) + 1;
      return { profile: updated, changed: true };
    }

    // Case 2: User wants full locker, but profile currently has defaults
    if (wantFull && currentMode === "defaults") {
      const backupPath = path.join(accountProfilesDir, "profile_athena_full_backup.json");
      let fullBase: any;
      if (fs.existsSync(backupPath)) {
        try {
          fullBase = JSON.parse(fs.readFileSync(backupPath, "utf8"));
        } catch {}
      }
      if (!fullBase) {
        const templatePath = path.join(this.profilesDir, "profile_athena.json");
        fullBase = JSON.parse(fs.readFileSync(templatePath, "utf8"));
      }

      // Merge any items purchased in shop while in defaults mode
      for (const [key, item] of Object.entries((profile.items || {}) as Record<string, any>)) {
        if (item?.attributes?.purchased_from_shop === true || item?.attributes?.earned_in_game === true) {
          fullBase.items[key] = item;
        }
      }

      if (!fullBase.stats) fullBase.stats = {};
      if (!fullBase.stats.attributes) fullBase.stats.attributes = {};

      fullBase.stats.attributes.locker_mode = "full";
      fullBase.stats.attributes.book_purchased = true;
      fullBase.rvn = (profile.rvn || 0) + 1;
      fullBase.commandRevision = (profile.commandRevision || 0) + 1;
      return { profile: fullBase, changed: true };
    }

    return { profile, changed: false };
  }
}

export default LockerService;
