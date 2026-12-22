/**
 * Agent Launch: the fixed-price USD offer for US and UK teams.
 * Published in English only (like Insights); other locales show a short note and defer to the
 * English URL. Every claim here traces to firm/COMPANY.md, firm/playbooks/pricing.md (Part 6),
 * firm/templates/sow.md, client/src/data/work.ts and the work copy in client/src/i18n/en/pages.ts.
 * The owner set the offer: each system shown here launches from USD 5,000. Change prices in both
 * places together.
 */

export const AGENT_LAUNCH_PATH = "/agent-launch";
export const AGENT_LAUNCH_PRICES = { core: 5000, plus: 8000, diagnostic: 1200 } as const;

export type DemoLink = { name: string; text: string; tryThis: string; url: string; image: string };

export type LaunchSystem = {
  key: "frontdesk" | "operations" | "revenue";
  label: string;
  title: string;
  text: string;
  does: string[];
  changes: string;
  fit: string;
  demos: DemoLink[];
};

export const agentLaunch = {
  metaTitle: "Agent Launch: AI Front Desk, Operations & Revenue Analytics | CubicTech",
  metaDescription: "Fixed-price software for US and UK small businesses: an AI front desk, operations that run themselves or a live revenue dashboard, built on your tools and live in 4–6 weeks. From USD 5,000.",
  englishNote: "This page is for US and UK teams and is published in English. Prices are in USD.",

  hero: {
    eyebrow: "Agent Launch · fixed price in USD",
    title: "Software that answers your customers, runs your operations and shows you the numbers.",
    subtitle:
      "Choose the system your business needs most: an AI front desk that books around the clock, operations that follow up without anyone chasing, or a revenue dashboard that replaces five tools. Each one is built on your own accounts, a person approves anything that matters, and the price is fixed in writing: from USD 5,000, live 4–6 weeks from kickoff.",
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
    price: "Launch from USD 5,000",
    doesTitle: "What it does",
    changesTitle: "What changes for you",
    tryThis: "Try it",
    open: "Open the live demo",
    chatNote: "The “Ask us anything” chat on this site is an assistant we built and run ourselves. Try it as a sample of the same craft.",
    systems: [
      {
        key: "frontdesk",
        label: "AI front desk",
        title: "Never lose a booking again, even after hours.",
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
        title: "Follow-ups that run themselves, with a person in control.",
        text: "Agents that take repetitive communication off your team. One researches prospects, writes personal outreach and books meetings for a person to close. The other sends the right customer email at every stage, and nothing leaves without approval.",
        does: ["Prospect research and fit scoring", "Personalised multi-step sequences, with every reply sorted", "Seven customer-lifecycle stages mapped end to end", "Deliverability and compliance checks, then one-click approval, before every send"],
        changes: "Your team stops spending hours researching, writing and chasing. Every message goes out on time, on brand and approved, and the hours you get back go to customers instead of inboxes.",
        fit: "Suited to sales-led teams and to regulated businesses that cannot risk a careless email.",
        demos: [
          {
            name: "FlowOps: AI sales outreach",
            text: "Researches, writes, follows up and books meetings.",
            tryThis: "Press Run, approve the first drafts, then try to sneak a bad email past the Gate lab.",
            url: "https://chaitanya-2002.github.io/client-work/sdr-email-agent-demo/sdr-client-demo.html",
            image: "/images/work/flowops-sdr-v2.webp",
          },
          {
            name: "Northwind: lifecycle email",
            text: "The right message at every stage, approved by a person.",
            tryThis: "Start the guided client walkthrough and click through the five decisions.",
            url: "https://chaitanya-2002.github.io/client-work/finance-email-agent-demo/client-demo.html",
            image: "/images/work/northwind-lifecycle.webp",
          },
        ],
      },
      {
        key: "revenue",
        label: "Revenue intelligence",
        title: "Every number that matters, on one screen.",
        text: "One dashboard for revenue, customers, sales pipeline, invoices, email and live chat, so the question “how are we doing this month?” takes seconds, not an afternoon.",
        does: ["Revenue and customer metrics with date ranges and comparisons", "Multi-pipeline CRM and lead inbox", "Invoicing, trials and billing views in more than one currency", "Email and live chat operations in the same app"],
        changes: "You stop checking five tools to understand the month. Revenue, customers, pipeline and cash owed sit in one place, in the detail you need to decide what to do next.",
        fit: "Built for subscription businesses; suited to any business that wants its numbers in one place.",
        demos: [
          {
            name: "Helix: revenue dashboard",
            text: "Revenue, customers, pipeline and billing together.",
            tryThis: "Switch the billing filter and currency, then open Pipeline Demo.",
            url: "https://chaitanya-2002.github.io/client-work/helix/",
            image: "/images/work/helix-analytics.webp",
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
      { title: "The numbers update", text: "Revenue, customers and pipeline appear on one dashboard, ready for your weekly review.", system: "Revenue intelligence" },
    ],
    note: "Launch one system at a time, each at a fixed price, or have several built together as a custom project.",
    tiersLink: "Compare the two tiers",
  },

  tiers: {
    eyebrow: "Pricing",
    title: "Two tiers. One system. One fixed price.",
    subtitle: "Every system on this page launches as Core or Plus. Prices are in USD and are fixed in your proposal before you sign.",
    core: {
      name: "Core",
      price: "USD 5,000",
      weeks: "4 weeks from kickoff",
      for: "One system, one channel, up to two of your tools.",
      items: [
        "One system from this page, tailored to one workflow",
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
      price: "USD 8,000",
      weeks: "6 weeks from kickoff",
      for: "One system with linked steps, two channels, up to three of your tools.",
      items: [
        "One system with up to 3 linked steps",
        "Two channels",
        "Up to 3 integrations with a self-serve API",
        "Owner dashboard: approvals, activity, hand-offs",
        "Tested on 100 examples, with a re-runnable test script",
        "Clickable prototype within 48 hours of kickoff",
        "Code, runbook, diagram, walkthrough video",
        "3 review rounds · 30-day defect warranty",
      ],
    },
    popular: "Most teams start here",
    paymentNote: "40% to start, 30% at the midpoint, 30% at launch.",
    excludedTitle: "Not included",
    excluded: [
      "A second system or workflow",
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
      "Not sure which job to start with? The one-week Diagnostic (USD 1,200) gives you a written plan with costed options. The full fee is credited if the build starts within 30 days.",
    custom: "Want several systems working together from day one? That is a custom build, from USD 10,000.",
    customCta: "See AI solutions",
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
    { q: "Can we start with one system and add the others later?", a: "Yes, and we recommend it. Start with the system that removes the most repetitive work, let it prove itself, then add the next. Each addition is its own fixed-price launch; building several at once is a custom project from USD 10,000." },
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
    text: "On a 30-minute call we will open the system closest to your business, live, and tell you honestly whether it fits USD 5,000, 8,000 or neither.",
    primary: "Book a 30-minute call",
    formTitle: "Or describe what you need in writing",
    formHint: "Which system interests you: front desk, operations or revenue dashboard? Which tools do you use today, and roughly how many enquiries or orders a week?",
  },
};
