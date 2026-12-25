/**
 * Agent Launch: the fixed-price USD offer for US and UK teams.
 * Published in English only (like Insights); other locales show a short note and defer to the
 * English URL. Every claim here traces to firm/COMPANY.md, firm/playbooks/pricing.md (Part 6),
 * firm/templates/sow.md, client/src/data/work.ts and the work copy in client/src/i18n/en/pages.ts.
 * Prices are starting prices for exactly the scope listed in each tier; Part 6 of the playbook holds
 * the market evidence. Every amount on the page is built from AGENT_LAUNCH_PRICES. `core` and
 * `diagnostic` match the USD card in shared/site.ts, so change those together.
 */

export const AGENT_LAUNCH_PATH = "/agent-launch";
export const AGENT_LAUNCH_PRICES = { core: 5000, plus: 8000, suite: 15000, diagnostic: 1200 } as const;

const usd = (amount: number) => `USD ${amount.toLocaleString("en-US")}`;
const { core, plus, suite, diagnostic } = AGENT_LAUNCH_PRICES;
/** Front desk and operations start as Core; the revenue dashboard joins several tools, so it starts as Plus. */
export const SEPARATE_TOTAL = core + core + plus;

export type DemoLink = { name: string; text: string; tryThis: string; url: string; image: string };

export type LaunchSystem = {
  key: "frontdesk" | "operations" | "revenue";
  label: string;
  price: string;
  title: string;
  text: string;
  does: string[];
  changes: string;
  fit: string;
  demos: DemoLink[];
};

export const agentLaunch = {
  metaTitle: "Agent Launch: AI Front Desk, Operations & Revenue Analytics | CubicTech",
  metaDescription: `Fixed-price AI systems for US and UK small businesses: an AI front desk, operations agents and a revenue dashboard. One from ${usd(core)}, all three connected from ${usd(suite)}.`,
  englishNote: "This page is for US and UK teams and is published in English. Prices are in USD.",

  hero: {
    eyebrow: "Agent Launch · fixed price in USD",
    title: "Software that answers your customers, runs your operations and shows you the numbers.",
    subtitle:
      `Launch the one system your business needs most, from ${usd(core)}, or all three working as one, from ${usd(suite)}. Each is built on your own accounts, a person approves anything that matters, and your price is fixed in writing before you sign.`,
    primaryCta: "Book a 30-minute call",
    secondaryCta: "See what you can launch",
    asyncCta: "Prefer writing? Describe what you need",
  },

  problem: {
    eyebrow: "Why this exists",
    title: "The demo is easy. Making it dependable is the real work.",
    text: "Your team answers the same questions, re-types the same data and chases the same leads every day. A chatbot or a Zapier flow gets you a demo. The hard part is making it right every time, connected to your tools, with someone accountable for it.",
    points: ["Tested against your own examples before launch", "A person approves anything that sends, pays or promises", "Your accounts, your code, your data"],
  },

  launch: {
    eyebrow: "What you can launch",
    title: "Three systems. Each one live, so you can try it before you buy.",
    subtitle: "Every system below is a working build you can open today on sample data. We tailor the one you choose to your business, your tools and your customers.",
    doesTitle: "What it does",
    changesTitle: "What changes for you",
    tryThis: "Try it",
    open: "Open the live demo",
    demoLabel: "Demo · sample data",
    chatNote: "The “Ask us anything” chat on this site is an assistant we built and run ourselves. Try it as a sample of the same craft.",
    systems: [
      {
        key: "frontdesk",
        label: "AI front desk",
        price: `From ${usd(core)}`,
        title: "Bookings answered around the clock, even after hours.",
        text: "An AI receptionist that books and reschedules appointments around the clock, fills last-minute cancellations from a waitlist and follows up with enquiries that went quiet.",
        does: ["Chat agent that books, reschedules and answers questions", "Automatic waitlist offers when a slot is cancelled", "Re-engagement messages for leads that never booked", "Owner dashboard with the week’s calendar and what the agent did"],
        changes: "Bookings stop slipping away after hours and to no-shows, and old enquiries are followed up without anyone on your team having to chase them.",
        fit: "Built for clinics and med spas; suited to any appointment-led business.",
        demos: [
          {
            name: "Aria: AI front desk",
            text: "The closest demo of a Core launch.",
            tryThis: "Chat with Aria as a patient and book a treatment, then open the Owner Dashboard.",
            url: "https://aria-frontdesk.vercel.app/",
            image: "/images/work/aria-frontdesk.webp",
          },
        ],
      },
      {
        key: "operations",
        label: "Operations on autopilot",
        price: `From ${usd(core)} per agent`,
        title: "Follow-ups that run themselves, with a person in control.",
        text: "Agents that take repetitive communication off your team. One drafts personal outreach from facts you can check, follows up and sorts the replies for a person to close. The other sends the right customer email at every stage, and nothing leaves without approval.",
        does: ["Prospect research and fit scoring", "Personalised multi-step sequences, with every reply sorted", "Seven customer-lifecycle stages mapped end to end", "Deliverability and compliance checks, then one-click approval, before every send"],
        changes: "Your team no longer spends its day researching, writing and chasing. Every message goes out on time and approved by a person.",
        fit: "Suited to sales-led teams and to regulated businesses that cannot risk a careless email.",
        demos: [
          {
            name: "FlowOps: AI sales outreach",
            text: "Drafts from facts you can check. A person approves every email.",
            tryThis: "Open the sample, approve a draft, then add a made-up number and try to approve that.",
            url: "https://flowops-sample.vercel.app",
            image: "/images/work/flowops-sdr-v4.webp",
          },
          {
            name: "Larkfield Finance: lifecycle email",
            text: "The right message at every stage, approved by a person.",
            tryThis: "Start the guided client walkthrough and click through the five decisions.",
            url: "https://chaitanya-2002.github.io/client-work/finance-email-agent-demo/client-demo.html",
            image: "/images/work/larkfield-finance.webp",
          },
        ],
      },
      {
        key: "revenue",
        label: "Revenue intelligence",
        price: `From ${usd(plus)}`,
        title: "See what changed this month, and because of whom.",
        text: "One dashboard for recurring revenue that reads like a bank passbook: what you opened the month with, every change, and where you closed. Each figure leads back to a customer.",
        does: ["A page for each month: who joined, paid more, paid less or left", "Renewals in the next 60 days, with the reason to call each customer", "How many customers stayed after 3, 6, 9 and 12 months", "Where revenue lands in a year at today’s pace, or at a different one"],
        changes: "You stop guessing why the total moved. The customers behind each change are listed, and the ones who need a call before they renew are at the top.",
        fit: "Built for subscription businesses; suited to any business whose customers pay every month.",
        demos: [
          {
            name: "Revantis: revenue passbook",
            text: "Every month’s revenue, entry by entry, on a made-up sample book.",
            tryThis: "Open Renewals to see who needs a call first, then move the sliders in What if.",
            url: "https://chaitanya-2002.github.io/client-work/revantis/",
            image: "/images/work/revantis.webp",
          },
        ],
      },
    ] satisfies LaunchSystem[],
  },

  flagship: {
    eyebrow: "The full picture",
    title: "Start with one system. Grow into a complete platform.",
    label: "Client project · live in production",
    name: "Superfox Roam",
    text: "Superfox Roam is a complete travel business online, built by us for a client: packages and an AI trip planner, bookings and payments, and the back office that runs it all. It shows where a single system can lead once you are ready for more.",
    points: ["Public website with 30 searchable holiday packages and a travel blog", "AI trip planner that drafts a day-by-day itinerary in about two minutes", "Online booking, payments and a customer account", "Sales workspace and admin console with roles", "SEO pre-rendering so every package page can rank"],
    tryThis: "Open the AI Planner from the top menu and ask for a 5-day Kerala trip.",
    open: "Visit Superfox Roam",
    url: "https://www.superfoxroam.com",
    image: "/images/work/superfox-roam.webp",
  },

  flow: {
    eyebrow: "How it fits together",
    title: "One connected flow, from first enquiry to final report.",
    subtitle: "Each system works on its own. Together they take the repetitive work out of the day, so your team spends its time on customers and decisions instead of chasing and re-typing.",
    steps: [
      { title: "An enquiry arrives", text: "A customer writes at 11 pm. The AI front desk answers, books the slot and confirms it.", system: "AI front desk" },
      { title: "Follow-up happens", text: "Quiet leads and new prospects receive personal, timely messages. A person approves each one with a click.", system: "Operations" },
      { title: "Everything is recorded", text: "Every booking, reply and approval lands in one log, so nothing depends on someone remembering.", system: "Action log" },
      { title: "The numbers update", text: "Revenue, customers and renewals appear on one dashboard, ready for your weekly review.", system: "Revenue intelligence" },
    ],
    note: "Launch one system at a time, or have all three built and connected as the Suite.",
    tiersLink: "Compare the options",
  },

  tiers: {
    eyebrow: "Pricing",
    title: "Start with one system. Or launch all three as one.",
    subtitle: "Each starting price buys exactly the scope listed under it. If you need more, your proposal names one fixed number before you sign.",
    core: {
      name: "Core",
      price: usd(core),
      weeks: "4 weeks from kickoff",
      for: "One agent for one job: the front desk, sales outreach or customer email.",
      items: [
        "One agent from this page, tailored to one workflow",
        "One channel: website chat, shared inbox or form",
        "Up to 2 integrations with a self-serve API",
        "Your FAQ and documents as its knowledge",
        "Approval inbox and a full action log",
        "Tested on 50 of your real examples",
        "Clickable prototype within 48 hours of kickoff",
        "Code, runbook, diagram, walkthrough video",
        "2 review rounds · 30-day defect warranty",
      ],
    },
    plus: {
      name: "Plus",
      price: usd(plus),
      weeks: "6 weeks from kickoff",
      for: "One system that goes deeper, or the revenue dashboard.",
      items: [
        "One system with up to 3 linked steps",
        "Two channels, or four views for the revenue dashboard",
        "Up to 3 integrations with a self-serve API",
        "Owner dashboard: approvals, activity, hand-offs",
        "Tested on 100 examples, with a re-runnable test script",
        "Clickable prototype within 48 hours of kickoff",
        "Code, runbook, diagram, walkthrough video",
        "3 review rounds · 30-day defect warranty",
      ],
    },
    suite: {
      name: "Suite",
      price: usd(suite),
      weeks: "12 weeks from kickoff, first system live by week 4",
      for: "All three systems, connected and working from the same records.",
      items: [
        "AI front desk",
        "One operations agent: sales outreach or customer email",
        "Revenue dashboard with four views",
        "An enquiry, its follow-up and its revenue on one record",
        "One sign-in, one approval inbox, one action log",
        "Up to 5 integrations with a self-serve API",
        "Each agent tested on 50 of your real examples",
        "Clickable prototype within 48 hours of kickoff",
        "Code, runbook, diagram, walkthrough video",
        "3 review rounds, one per system · 30-day defect warranty",
      ],
    },
    from: "From",
    popular: "Best first step",
    suiteNote: `Launched one by one, the same three start at ${usd(SEPARATE_TOTAL)} in total.`,
    paymentNote: "40% to start, 30% at the midpoint, 30% at launch.",
    helpTitle: "Not sure, or need something else?",
    excludedTitle: "Not included",
    excluded: [
      "Systems, agents or workflows beyond the option you choose",
      "Model training or fine-tuning",
      "SMS, WhatsApp, voice or phone agents; mobile apps",
      "Data clean-up or migration beyond the agreed source",
      "Tools without a self-serve API",
      "Patient health information, card data or regulated advice",
      "Legal or compliance sign-off",
      "Consent to contact your customers, which stays with you",
      "AI usage, hosting and licences, which are listed in your proposal and billed at cost",
    ],
    diagnostic:
      `Not sure which job to start with? The one-week Diagnostic (${usd(diagnostic)}) gives you a written plan with costed options. The full fee is credited if the build starts within 30 days.`,
    custom: "Need two systems, both operations agents or something not listed here? Tell us the job and we will price that exact scope.",
    customCta: "See AI solutions",
  },

  // Published prices only, read December 2026. Sources and dates: firm/playbooks/pricing.md Part 6.
  compare: {
    eyebrow: "Is it worth it?",
    title: "What the same job costs elsewhere.",
    subtitle: "Check us against the alternatives before you call. These are published prices we read in December 2026.",
    options: [
      {
        name: "Ready-made subscriptions",
        price: "About USD 50–900 a month for an AI receptionist",
        text: "AI sales agents start at a few hundred dollars a month, and a professional sales CRM is about USD 100 per person. Quick to start, and most receptionists answer the phone too. You rent each tool separately and work the way it works.",
        best: "Best when a standard tool already fits how you work. If it does, we will tell you to buy it.",
      },
      {
        name: "An AI agency",
        price: "About USD 5,000–25,000 for a first agent",
        text: "Smaller providers start near USD 2,500 for a simple automation. AI projects reviewed by clients on Clutch typically cost USD 10,000–49,999. You get a larger team, and often a monthly fee after launch.",
        best: "Best when you need a team on site, formal compliance work or several projects at once.",
      },
      {
        name: "Agent Launch",
        price: `From ${usd(core)} for one, ${usd(suite)} for all three`,
        text: "Built around your workflow, on your accounts, by the person you speak to. You pay once for the build and own the code. AI usage and hosting are billed at cost.",
        best: "Best when standard tools don’t fit, and you want to own the result.",
      },
    ],
    moreTitle: "What you get from each, and where the prices come from",
    note: "Ranges come from vendor and agency price pages and from client reviews on Clutch. Scope differs, so treat them as a guide.",
  },

  how: {
    eyebrow: "Process",
    title: "How it works",
    beforeLabel: "Before we start",
    before: ["Free 30-minute call", "Proposal with one fixed price, valid 14 days", "Sign the SOW and pay 40%"],
    coreTitle: "Core: 4 weeks",
    core: [
      { week: "Week 1", text: "Kickoff and access. Clickable prototype within 48 hours. Your examples collected, tools connected in staging." },
      { week: "Week 2", text: "The agent runs end to end in staging. Review 1, then the 30% midpoint payment." },
      { week: "Week 3", text: "Approval rules, failure handling and test results against the agreed pass rate. Review 2." },
      { week: "Week 4", text: "Launch on your accounts once it passes. Runbook, walkthrough, handover. Final 30%; the 30-day warranty starts." },
    ],
    plusTitle: "Plus: 6 weeks",
    plus: [
      { week: "Weeks 1–2", text: "Kickoff, 48-hour prototype, examples collected, first channel and tools connected in staging." },
      { week: "Week 3", text: "All linked steps run end to end. Review 1, then the 30% midpoint payment." },
      { week: "Weeks 4–5", text: "Second channel, owner dashboard, approval rules, test results. Reviews 2 and 3." },
      { week: "Week 6", text: "Launch once it passes. Test script, runbook, walkthrough, handover. Final 30%; warranty starts." },
    ],
    suiteTitle: "Suite: 12 weeks",
    suite: [
      { week: "Weeks 1–4", text: "Kickoff and 48-hour prototype. The first agent is built, tested on your examples and live. Review 1." },
      { week: "Weeks 5–8", text: "The second agent goes live on the same approval inbox and log. Review 2, with the 30% midpoint payment at week 6." },
      { week: "Weeks 9–11", text: "The revenue dashboard connects to your tools and to both agents. Review 3." },
      { week: "Week 12", text: "Final checks across all three, runbook, walkthrough, handover. Final 30%; warranty starts." },
    ],
    delayNote: "Dates assume access, examples and approvals arrive on time. Delays on either side move the dates by the same amount.",
  },

  builder: {
    eyebrow: "Who builds it",
    name: "Chaitanya Khurana",
    role: "Founder & principal engineer",
    text: "Chaitanya scopes, designs and builds every CubicTech project, from websites to AI agents and full web applications. You talk to the person writing the code, from the first call to handover.",
    location: "Based in India (IST, UTC+5:30)",
    more: "More about us",
  },

  terms: {
    eyebrow: "Terms",
    title: "Terms in plain English",
    items: [
      { title: "Fixed price", text: "One price in your proposal. Any change is quoted in writing and starts only after you approve it." },
      { title: "Pay by milestone", text: "40% to start, 30% at the midpoint, 30% at launch. Invoices are due within 7 days." },
      { title: "You own the code", text: "Once paid in full, the deliverables and source code made for you are yours. Open-source parts keep their own licences." },
      { title: "Your accounts", text: "Hosting, domain and data sit on accounts in your name, or we set them up and transfer them to you." },
      { title: "30-day warranty", text: "Code bugs, or the agent falling below the agreed pass rate, are fixed free for 30 days." },
      { title: "NDA on request", text: "Send your NDA and we'll sign it before you share details." },
      { title: "14-day exit", text: "Either side can end the contract with 14 days' written notice. You get everything built so far, in a usable state." },
      { title: "No hidden costs", text: "AI usage, hosting and licences are estimated and listed in your proposal." },
    ],
  },

  faqEyebrow: "FAQ",
  faqTitle: "Questions US and UK teams ask first",
  faq: [
    { q: "Are the demos on this page the finished product?", a: "They are working builds running on sample data, so you can judge the quality before you commit. We tailor the system you choose to your workflow, your tools and your brand, then launch it on accounts in your name." },
    { q: "Can we start with one system and add the others later?", a: "Yes, and we recommend it. Start with the system that removes the most repetitive work, let it prove itself, then add the next. Each addition is its own fixed-price launch. If you already know you want all three, the Suite costs less than launching them one by one." },
    { q: "Why does the price start from a number instead of being one flat fee?", a: "Because the scope differs. The starting price buys exactly what is listed under each option. More channels, tools or steps add work, so they add cost. Either way, your proposal names one fixed number before you sign, and it does not move unless you approve a change in writing." },
    { q: "Would a ready-made subscription be cheaper?", a: "Sometimes, yes. If a standard receptionist or CRM tool fits how you work, it is quicker and cheaper to start with, and we will say so on the call. A build makes sense when the tools don't fit your workflow, don't talk to each other, or you want to own the system instead of renting it." },
    { q: "How do calls work across time zones?", a: "We're in India (UTC+5:30). The booking page shows open slots in your own time zone. Written weekly updates and a staging link mean nothing depends on being online at the same time. You can also describe the job in writing and get a reply within one working day." },
    { q: "What do we sign?", a: "A written proposal with one fixed price, valid 14 days, then a statement of work listing scope, exclusions, milestones and the test pass rate. We sign your NDA first if you want one." },
    { q: "Who owns the code?", a: "You do, once paid in full: every deliverable and the source code made for your project. Open-source components stay under their own licences. We keep our existing tools and license them to you as part of the deliverables." },
    { q: "How do we pay?", a: "40% to start, 30% at the midpoint, 30% at launch, invoiced in USD and due within 7 days. You review each milestone before paying for the next." },
    { q: "How do you handle our data?", a: "The agent uses only the data the workflow needs, on cloud accounts in your name. We use AI providers whose business terms don't train on your data, and we document where your data goes. If the agent will handle personal data of UK or EU residents, the data-protection terms are agreed in writing before work starts." },
    { q: "How will we know what's happening?", a: "A private project portal shows milestones, written weekly updates, quotes and invoices. A staging link lets you try the agent while it's built. We reply within one working day." },
    { q: "What if the agent gets things wrong?", a: "We scope it to tasks it can do reliably, test it on your real examples against an agreed pass rate, limit what it's allowed to do, and require a person's approval to send, pay or promise anything. Every action is logged." },
    { q: "What if the project goes wrong?", a: "The price is fixed and you pay by milestone. Changes are quoted in writing before they start. If either side ends the contract, you get everything built so far in a usable state." },
    { q: "You're one person. What's the risk?", a: "The founder scopes, designs and builds every project and is your contact throughout. We run one Agent Launch build at a time, so your start date is real. The code, runbook and accounts are yours, so any developer can take over." },
    { q: "What will it cost to run each month?", a: "AI usage, hosting and licences are paid by you directly or billed at cost. We estimate them during scoping, list them in your proposal and set usage alerts." },
  ],

  cta: {
    title: "Tell us which part of your day you want back.",
    text: "On a 30-minute call we will open the system closest to your business, live, and tell you honestly whether you need one system, all three or none.",
    primary: "Book a 30-minute call",
    formTitle: "Or describe what you need in writing",
    formHint: "Which system interests you: front desk, operations or revenue dashboard? Which tools do you use today, and roughly how many enquiries or orders a week?",
  },
};
