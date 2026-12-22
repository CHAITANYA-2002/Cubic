import { Hono } from "hono";
import { isGstin } from "../../shared/billing";
import { expenseInput, type Expense } from "../../shared/crm";
import type { AppEnv } from "../env";
import { expenses } from "../db/tables";
import { HttpError, parseId, readJson } from "../http";
import { logActivity } from "../os/activity";
import { audit } from "../security/audit";

/** Business expenses. Mounted behind requireUser + the "expenses" area. */
export const expenseRoutes = new Hono<AppEnv>();

/** Parsed expense with GST fields checked: a vendor GSTIN must be well formed, and ITC needs one. */
function parseExpense(body: unknown) {
  const input = expenseInput.parse(body);
  const vendorGstin = input.vendorGstin.toUpperCase();
  if (vendorGstin && !isGstin(vendorGstin)) throw new HttpError(400, "That vendor GSTIN does not look right (15 characters, e.g. 08ABCDE1234F1Z5).");
  if (input.itcEligible && !vendorGstin) throw new HttpError(400, "Input tax credit needs the vendor's GSTIN.");
  if (input.itcEligible && input.gstInr <= 0) throw new HttpError(400, "Enter the GST paid to claim input tax credit.");
  return { ...input, vendorGstin };
}

expenseRoutes.get("/api/os/expenses", async (c) => {
  const rows = await expenses.all(c.env.DB);
  return c.json(rows.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id));
});

expenseRoutes.post("/api/os/expenses", async (c) => {
  const db = c.env.DB;
  const input = parseExpense(await readJson(c));
  const stamp = new Date().toISOString();
  const row: Omit<Expense, "id"> = { ...input, createdAt: stamp, updatedAt: stamp };
  const label = `Expense: ₹${input.amountInr.toLocaleString("en-IN")} ${input.category}${input.vendor ? ` (${input.vendor})` : ""}`;
  const [inserted] = await db.batch([expenses.insert(db, row), ...logActivity(db, "expense", label)]);
  return c.json(expenses.firstRow(inserted), 201);
});

expenseRoutes.patch("/api/os/expenses/:id", async (c) => {
  const db = c.env.DB;
  const id = parseId(c);
  const previous = await expenses.byId(db, id);
  if (!previous) throw new HttpError(404, "Expense not found");
  const input = parseExpense({ ...previous, ...(await readJson(c)) });
  return c.json(expenses.firstRow(await expenses.update(db, id, { ...input, updatedAt: new Date().toISOString() }).run()));
});

expenseRoutes.delete("/api/os/expenses/:id", async (c) => {
  const db = c.env.DB;
  const id = parseId(c);
  const previous = await expenses.byId(db, id);
  if (!previous) throw new HttpError(404, "Expense not found");
  await db.batch([expenses.remove(db, id), await audit(c, { action: "record.delete", entity: "expense", entityId: id, before: previous })]);
  return c.body(null, 204);
});
