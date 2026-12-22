import { Hono } from "hono";
import path from "node:path";
import { loadRoutes } from "./utils/startup/loadRoutes";
import { Vyne } from "./shared/constants/errors";
import logger from "./infrastructure/logger/logger";
import { cors } from "hono/cors";
import AutoRotateService from "./core/services/shop/auto-rotate";

const app = new Hono({ strict: false });

app.use("*", cors());

app.notFound((c) => c.json(Vyne.basic.notFound, 404));

app.use(async (c, next) => {
  if (c.req.path === "/images/icons/gear.png" || c.req.path === "/favicon.ico") await next();
  else {
    await next();

    logger.backend(`${c.req.path} | ${c.req.method} | Status ${c.res.status}`);
  }
});

await loadRoutes(path.join("src", "routes"), app);

// Initialize Auto Rotate Item Shop
AutoRotateService.getInstance().init();

logger.backend("Vyne started on port 5595");

export default {
  port: 5595,
  fetch: app.fetch,
}