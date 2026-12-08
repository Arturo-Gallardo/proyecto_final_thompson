import { startPage } from "../core/page.js";
import { orderView } from "../views/operations/orders.js";

startPage(() => orderView("purchase"), true);
