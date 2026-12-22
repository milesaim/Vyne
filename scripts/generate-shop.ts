#!/usr/bin/env bun
/**
 * Script pour générer la boutique à partir de shop-config.json
 * Usage: bun run scripts/generate-shop.ts
 */

import ShopGenerator from "../src/core/services/shop/shop-generator";

console.log("🛒 Génération de la boutique depuis shop-config.json...\n");

try {
  const generator = new ShopGenerator();
  const shop = generator.generateShop();
  
  const dailyCount = shop.storefronts[0]?.catalogEntries.length || 0;
  const featuredCount = shop.storefronts[1]?.catalogEntries.length || 0;

  console.log(`📊 Boutique générée:`);
  console.log(`   • Daily items: ${dailyCount}`);
  console.log(`   • Featured items: ${featuredCount}`);
  console.log("");

  generator.saveGeneratedShop();
  
  console.log("✅ Boutique générée avec succès!");
  console.log("📁 Fichiers mis à jour:");
  console.log("   • static/shop/v1.json");
  console.log("   • static/shop/v2.json");
  console.log("   • static/shop/v3.json");
  console.log("");
  console.log("💡 Pour modifier la boutique:");
  console.log("   1. Éditer static/shop/shop-config.json");
  console.log("   2. Relancer: bun run scripts/generate-shop.ts");
  console.log("   3. Redémarrer le serveur");

} catch (error: any) {
  console.error("❌ Erreur:", error.message);
  process.exit(1);
}
