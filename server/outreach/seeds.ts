import type { TemplateInput } from "../../shared/outreach";
import type { D1Database } from "../db/d1";

/**
 * Starting templates, adapted from firm/templates/outreach-messages.md and client-comms.md. They are
 * skeletons: [square brackets] are for the principal to fill from real research before sending.
 * Seeded once, when the table is empty; the owner edits them in Outreach → Templates.
 */
export const DEFAULT_TEMPLATES: readonly TemplateInput[] = [
  {
    key: "inbound-first-reply",
    name: "Inbound: first reply (within 2 hours)",
    channel: "email",
    stage: "inbound",
    subject: "Re: your enquiry about {{service}}",
    body: "Hi {{first_name}}, thanks for reaching out about [what they actually wrote, in their words].\n\nTwo quick questions before we talk, so the call is useful:\n1. What made this urgent right now?\n2. What have you already tried?\n\nYou can pick a time that suits you here: {{booking_link}}\n\nIf it turns out we are not the right fit, I will tell you on the call and point you to someone who is.\n\n{{sender_name}}",
    active: true,
  },
  {
    key: "inbound-first-reply-wa",
    name: "Inbound: first reply on WhatsApp",
    channel: "whatsapp",
    stage: "inbound",
    subject: "",
    body: "Hi {{first_name}}, {{sender_name}} here. Thanks for your message about [what they asked for]. What made this urgent right now? Happy to talk; pick any time here: {{booking_link}}",
    active: true,
  },
  {
    key: "cold-touch-1",
    name: "Cold email: touch 1",
    channel: "email",
    stage: "cold",
    subject: "[specific thing, 4 words max]",
    body: "Hi {{first_name}},\n\n[One line about the observed thing at {{company}}. Specific and verifiable.]\n\n[One line on the likely cost, as a question.]\n\n[One line of proof: something real we built for a similar problem.]\n\nWorth fifteen minutes? Happy to just send you what I found, either way.\n\n{{sender_name}}",
    active: true,
  },
  {
    key: "cold-touch-2",
    name: "Cold email: touch 2 (day 4, give something)",
    channel: "email",
    stage: "follow-up",
    subject: "Re: [same subject as touch 1]",
    body: "Hi {{first_name}},\n\nFollowing up with something more useful than a follow-up: [a short walkthrough or notes on what is slowing {{company}} down].\n\nYours to use whether or not we ever talk.\n\n{{sender_name}}",
    active: true,
  },
  {
    key: "cold-touch-3",
    name: "Cold email: touch 3 (day 11, permission to close)",
    channel: "email",
    stage: "follow-up",
    subject: "Re: [same subject as touch 1]",
    body: "Hi {{first_name}},\n\nShould I close the file on this? No hard feelings either way; I just do not want to keep landing in your inbox.\n\n{{sender_name}}",
    active: true,
  },
  {
    key: "post-call-recap",
    name: "Post-call recap (same day)",
    channel: "email",
    stage: "post-call",
    subject: "Recap of our call",
    body: "Hi {{first_name}}, good talking today. Writing down what I heard so you can correct me if I got it wrong.\n\nThe problem: [their words, verbatim]\nWhat it costs today: [the number you worked out together]\nWhat we discussed doing: [one or two lines]\nWhat I still need from you: [anything outstanding]\n\nI will send a scope and price by [specific day]. Anything I misheard?\n\n{{sender_name}}",
    active: true,
  },
  {
    key: "delivery-checkin",
    name: "After delivery: check-in (+7 days)",
    channel: "email",
    stage: "delivery",
    subject: "How is everything running?",
    body: "Hi {{first_name}}, it has been a week since we handed over [project]. Is everything working as expected? Anything that feels off, tell me and I will look at it.\n\n{{sender_name}}",
    active: true,
  },
  {
    key: "testimonial-ask",
    name: "After delivery: testimonial ask (+14 days)",
    channel: "email",
    stage: "delivery",
    subject: "One small thing",
    body: "{{first_name}}, one small thing. Would this be fair to quote on the site?\n\n\"[Drafted sentence built from what they actually said on a call.]\"\n\nChange anything that is not right, or write your own if you prefer. And if you would rather not, that is completely fine.\n\n{{sender_name}}",
    active: true,
  },
  {
    key: "referral-ask",
    name: "After delivery: referral ask (+21 days)",
    channel: "email",
    stage: "referral",
    subject: "A quick ask",
    body: "{{first_name}}, glad this is working out.\n\nOne ask: is there anyone in your network dealing with [the specific problem they had]? Even one name genuinely helps me at this stage.\n\n{{sender_name}}",
    active: true,
  },
  {
    key: "results-check",
    name: "After delivery: first results (+30 days)",
    channel: "email",
    stage: "delivery",
    subject: "A month in",
    body: "Hi {{first_name}}, it has been about a month since launch. What has changed for {{company}} so far? [Ask about the number you agreed to watch.]\n\n{{sender_name}}",
    active: true,
  },
  {
    key: "care-offer",
    name: "After delivery: care-plan offer (+45 days)",
    channel: "email",
    stage: "delivery",
    subject: "Keeping [project] in good shape",
    body: "Hi {{first_name}}, [project] has been live for about six weeks. If it would help to have someone keeping an eye on it, [describe the care plan: what is covered, response time, monthly price].\n\nNo pressure either way.\n\n{{sender_name}}",
    active: true,
  },
  {
    key: "reactivate",
    name: "Reconnect with a past client",
    channel: "email",
    stage: "follow-up",
    subject: "Checking in",
    body: "Hi {{first_name}}, it has been a while. How are things at {{company}}? [One line on something specific you noticed about them recently.]\n\nIf anything is on the list that I could help with, I am around.\n\n{{sender_name}}",
    active: true,
  },
  {
    key: "overdue-first-chase",
    name: "Overdue payment: first chase (day 1)",
    channel: "email",
    stage: "collections",
    subject: "Invoice for [milestone]",
    body: "Hi {{first_name}}, the invoice for [milestone] was due yesterday, likely just missed in the queue. Could you check with [finance contact]? Attaching it again for convenience.\n\n{{sender_name}}",
    active: true,
  },
  {
    key: "graceful-decline",
    name: "Graceful decline (not a fit)",
    channel: "email",
    stage: "decline",
    subject: "Re: your enquiry",
    body: "Hi {{first_name}}, thanks for the detail. Being straight with you: this is not the right fit for us. [Honest one-line reason.]\n\nFor what you are describing, [specific alternative] would serve you better and cost you less.\n\nIf [the thing that would make it a fit] changes, do come back.\n\n{{sender_name}}",
    active: true,
  },
];

const INSERT =
  "INSERT OR IGNORE INTO message_templates (key, name, channel, stage, subject, body, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)";

/** Seeds the defaults when the table is empty. Safe under concurrency: keys are unique. */
export async function seedTemplatesIfEmpty(db: D1Database): Promise<void> {
  const row = await db.prepare("SELECT COUNT(*) AS n FROM message_templates").first<{ n: number }>();
  if (Number(row?.n ?? 0) > 0) return;
  const stamp = new Date().toISOString();
  await db.batch(DEFAULT_TEMPLATES.map((t) => db.prepare(INSERT).bind(t.key, t.name, t.channel, t.stage, t.subject, t.body, t.active ? 1 : 0, stamp, stamp)));
}
