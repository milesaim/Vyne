import fs from "node:fs";
import path from "node:path";
import ini from "ini";

export class ConfigLoader {
  private static config: any = null;

  static load(): any {
    if (this.config) {
      return this.config;
    }

    const configPath = path.join(__dirname, "..", "..", "config", "config.ini");
    const configContent = fs.readFileSync(configPath, "utf-8");
    this.config = ini.parse(configContent);
    return this.config;
  }

  static reload(): any {
    this.config = null;
    return this.load();
  }

  static get(section: string, key?: string): any {
    const config = this.load();
    if (key) {
      return config[section]?.[key];
    }
    return config[section];
  }

  static isFullLocker(): boolean {
    // Reload config so changes in config.ini take effect immediately
    this.config = null;
    const config = this.load();
    const val =
      config["Locker"]?.bFullLocker ??
      config["Locker"]?.fullLocker ??
      config?.bFullLocker ??
      config?.fullLocker;

    if (val === undefined || val === null) {
      return true; // Default is full locker
    }
    const str = String(val).trim().toLowerCase();
    return str === "true" || str === "1" || str === "yes";
  }
}

export default ConfigLoader;
