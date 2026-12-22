import type { Hono } from "hono";
import ShopGenerator from "../core/services/shop/shop-generator";
import AutoRotateService from "../core/services/shop/auto-rotate";

export default function (app: Hono) {
  // Endpoint pour tourner immédiatement la boutique aléatoirement
  app.post("/admin/shop/rotate", async (c) => {
    try {
      const autoRotate = AutoRotateService.getInstance();
      const result = await autoRotate.rotateNow();

      return c.json({
        message: "Shop rotated successfully",
        ...result,
      });
    } catch (error: any) {
      return c.json({
        success: false,
        error: error.message,
      }, 500);
    }
  });

  // Endpoint pour voir le statut de la prochaine rotation
  app.get("/admin/shop/status", async (c) => {
    try {
      const autoRotate = AutoRotateService.getInstance();
      const nextDate = autoRotate.getNextRotationDate();

      return c.json({
        success: true,
        nextRotation: nextDate.toISOString(),
        minutesRemaining: Math.round((nextDate.getTime() - Date.now()) / 1000 / 60),
      });
    } catch (error: any) {
      return c.json({
        success: false,
        error: error.message,
      }, 500);
    }
  });

  // Endpoint pour régénérer la boutique depuis shop-config.json
  app.post("/admin/shop/regenerate", async (c) => {
    try {
      const generator = new ShopGenerator();
      generator.saveGeneratedShop();

      return c.json({
        success: true,
        message: "Shop regenerated successfully from shop-config.json",
        timestamp: new Date().toISOString()
      });
    } catch (error: any) {
      return c.json({
        success: false,
        error: error.message
      }, 500);
    }
  });

  // Endpoint pour prévisualiser la boutique générée
  app.get("/admin/shop/preview", async (c) => {
    try {
      const generator = new ShopGenerator();
      const shop = generator.generateShop();

      return c.json({
        success: true,
        shop: shop,
        dailyCount: shop.storefronts[0]?.catalogEntries.length || 0,
        featuredCount: shop.storefronts[1]?.catalogEntries.length || 0
      });
    } catch (error: any) {
      return c.json({
        success: false,
        error: error.message
      }, 500);
    }
  });
}
