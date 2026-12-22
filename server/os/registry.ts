import { billingAlerts } from "../billing/alerts";
import { careAlerts } from "../care/alerts";
import { careSearches } from "../care/search";
import { crmAlerts } from "../crm/alerts";
import { crmSearches } from "../crm/search";
import { deliveryAlerts } from "../delivery/alerts";
import { outreachAlerts } from "../outreach/alerts";
import { reportAlerts } from "../reports/alerts";
import type { AlertProvider, SearchSource } from "./registry-types";

/** Every module's alert providers. The activity feed runs each one the user's role allows. */
export const ALERT_PROVIDERS: AlertProvider[] = [...crmAlerts, ...outreachAlerts, ...billingAlerts, ...deliveryAlerts, ...careAlerts, ...reportAlerts];

/** Search sources added by modules, after the built-in ones in extras.ts. */
export const EXTRA_SEARCHES: SearchSource[] = [...crmSearches, ...careSearches];
