import type { Hono } from "hono";
import crypto from "crypto";

export default function (app: Hono) {
  const handlePurchaseToken = async (c: any) => {
    const token = "NEXA-PURCHASE-TOKEN-" + crypto.randomUUID();
    const orderId = crypto.randomUUID().replace(/-/g, "");
    return c.json({
      purchaseToken: token,
      token: token,
      orderId: orderId,
      transactionId: orderId,
      status: "SUCCESS",
      syncToken: token,
    });
  };

  // EOS Ecom & Payment services purchase token endpoints
  app.all("/epic/payment/v1/token", handlePurchaseToken);
  app.all("/epic/payment/v1/purchaseToken", handlePurchaseToken);
  app.all("/epic/payment/v1/purchase/token", handlePurchaseToken);
  app.all("/epic/payment/v1/orders/token", handlePurchaseToken);
  app.all("/epic/payment/v1/accounts/:accountId/token", handlePurchaseToken);

  app.all("/epic/ecom/v1/token", handlePurchaseToken);
  app.all("/epic/ecom/v1/purchaseToken", handlePurchaseToken);
  app.all("/epic/ecom/v1/purchase/token", handlePurchaseToken);
  app.all("/epic/ecom/v1/orders/checkoutToken", handlePurchaseToken);
  app.all("/epic/ecom/v1/orders/:orderId/token", handlePurchaseToken);
  app.all("/epic/ecom/v1/checkout/token", handlePurchaseToken);

  // Ecom / Payment fallback endpoints
  app.all("/ecom/payment/v1/purchase/token", handlePurchaseToken);
  app.all("/ecom/payment/v1/token", handlePurchaseToken);
  app.all("/ecom/payment/v1/purchaseToken", handlePurchaseToken);

  // Order processor endpoints
  app.all("/orderprocessor/api/public/users/:accountId/purchaseToken", handlePurchaseToken);
  app.all("/orderprocessor/api/public/purchaseToken", handlePurchaseToken);
  app.all("/orderprocessor/api/public/orders/purchaseToken", handlePurchaseToken);
  app.all("/orderprocessor/api/public/orders/:orderId/purchaseToken", handlePurchaseToken);

  // Ecommerce integration endpoints
  app.all("/ecommerceintegration/api/public/platforms/:platform/orders/checkoutToken", handlePurchaseToken);
  app.all("/ecommerceintegration/api/public/orders/checkoutToken", handlePurchaseToken);
  app.all("/ecommerceintegration/api/public/purchaseToken", handlePurchaseToken);
  app.all("/ecommerceintegration/api/public/users/:accountId/orders/checkoutToken", handlePurchaseToken);

  // Game/Generic purchase token endpoints
  app.all("/api/v1/payment/purchaseToken", handlePurchaseToken);
  app.all("/api/v1/purchaseToken", handlePurchaseToken);
  app.all("/fortnite/api/game/v2/purchaseToken", handlePurchaseToken);
  app.all("/fortnite/api/purchaseToken", handlePurchaseToken);
  app.all("/purchaseToken", handlePurchaseToken);
  app.all("/purchase/token", handlePurchaseToken);

  // Receipt verification endpoint
  app.all("/receipt-validator/api/v1/receipts", async (c) => {
    return c.json({ status: "OK", valid: true });
  });

  // Fallbacks for any remaining /epic/payment or /epic/ecom token requests
  app.all("/epic/payment/v1/*", handlePurchaseToken);
  app.all("/epic/ecom/v1/*", handlePurchaseToken);
}
