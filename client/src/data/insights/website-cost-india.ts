import type { Article } from "./types";

export const websiteCostIndia: Article = {
  slug: "website-cost-in-india",
  title: "How much does a website cost in India? An honest breakdown",
  description: "What a landing page, business website, web app or AI agent really costs in India, what moves the price, and the running costs nobody puts in the quote.",
  excerpt: "Why two quotes for “a website” can be ten times apart, what each kind of build costs, and the questions that make quotes comparable.",
  topic: "Pricing",
  published: "2026-12-03",
  service: "web-development",
  cover: { src: "/images/photos/laptop-glow.webp", alt: "A laptop lit up on a dark desk." },
  art: "website",
  takeaways: [
    "A one-page landing site, a ten-page business website and a web app with logins are three different products with three different prices.",
    "The price is driven by unique designs, custom features, content, integrations and languages, not by the technology.",
    "Ask for one fixed price in writing, payments tied to milestones, and ownership of the code on full payment.",
  ],
  sections: [
    {
      heading: "Why two quotes for “a website” can be ten times apart",
      blocks: [
        { type: "p", text: "Ask five developers what a website costs and you will get five answers. That is not because some of them are dishonest. It is because “a website” covers everything from a template with your logo on it to a custom system that takes bookings, sends invoices and ranks on Google." },
        { type: "p", text: "A low quote usually means a ready-made theme, your text pasted in, and little after launch. A high quote usually includes design from scratch, writing, search setup, integrations and support. Neither is wrong. The only question that matters is whether the quote matches what your business needs the site to **do**." },
      ],
    },
    {
      heading: "The four things you might actually be buying",
      blocks: [
        {
          type: "list",
          items: [
            "**Landing page or microsite.** One page, one goal: enquiries, sign-ups or a launch. Fast to build (ours go live in 48 hours) and easy to test.",
            "**Business website.** Several pages (services, work, about, contact) that explain what you do, earn trust and turn visitors into enquiries.",
            "**Web application.** Logins, data and workflows: bookings, customer portals, dashboards, internal tools. This is software, not a brochure.",
            "**AI agent or automation.** Software that reads, writes and acts: answers enquiries, drafts follow-ups, pulls fields out of documents.",
          ],
        },
        { type: "p", text: "Most businesses need the second one first. The third and fourth earn their cost when a manual process is eating staff hours every week. More on that in [7 signs it is time for your own software](/insights/whatsapp-excel-to-custom-software)." },
      ],
    },
    {
      heading: "What we charge, in the open",
      blocks: [
        { type: "p", text: "Most studios ask you to “get in touch for a quote”. Our starting prices are published on the [pricing page](/pricing), and the table below reads from the same live price list:" },
        { type: "prices", offers: ["landing", "website", "webapp", "ai", "care"] },
        { type: "note", text: "These are starting prices for the smallest version of each build. More pages, features or integrations cost more. Every project gets one fixed price in a written proposal before any work starts, and you pay in three milestones: 40% to start, 30% at the midpoint, 30% on delivery." },
      ],
    },
    {
      heading: "What pushes the price up, and what brings it down",
      blocks: [
        { type: "h3", text: "Up" },
        {
          type: "list",
          items: [
            "**Unique page designs.** Ten pages built from three layouts cost far less than ten pages each designed from scratch.",
            "**Custom features.** Booking, payments, calculators, member areas and admin panels are each small pieces of software.",
            "**Content.** If the developer writes the words and sources the photos, that is real work and should be in the quote.",
            "**Integrations.** Payment gateways, CRMs, WhatsApp, accounting and email tools each need setup and testing.",
            "**Languages.** Every extra language adds translation, layout checks and, for Arabic, right-to-left layout. This site runs in five.",
            "**Speed and search done properly.** Pre-rendered pages, structured data and optimised images take time, and they are what get a site found.",
          ],
        },
        { type: "h3", text: "Down" },
        {
          type: "list",
          items: [
            "Launch with fewer pages and add more once you know what visitors read.",
            "Bring your own brand, logo and photos if you have them.",
            "Phase the features: launch the website now, add the booking system next quarter.",
          ],
        },
      ],
    },
    {
      heading: "The running costs nobody puts in the quote",
      blocks: [
        {
          type: "list",
          items: [
            "**Domain name**, renewed every year.",
            "**Hosting.** Close to nothing for a fast static website on a modern platform; more for a web app with a database and file storage.",
            "**Business email** on your own domain.",
            "**Paid themes, plugins or software licences**, often renewed yearly.",
            "**Payment gateway fees** on every transaction, if you sell online.",
            "**Maintenance**: updates, backups, security fixes and small changes. Budget for it monthly, or plan to pay someone when something breaks.",
          ],
        },
        { type: "p", text: "Ask every developer you speak to for a written list of these. A cheap build with expensive surprises is not cheap." },
      ],
    },
    {
      heading: "How to compare quotes fairly",
      blocks: [
        {
          type: "list",
          ordered: true,
          items: [
            "Ask what is included, page by page and feature by feature.",
            "Ask who owns the code, the domain and the hosting account.",
            "Ask for the payment schedule. Avoid paying 100% upfront.",
            "Ask to open sites they have built, live, on your phone. Screenshots and mock-ups prove nothing.",
            "Ask what happens after launch: the warranty period, the response time and the monthly cost.",
            "Ask how the site will be found. “SEO-friendly” is not a plan.",
          ],
        },
        { type: "p", text: "We wrote a longer checklist: [10 questions to ask before you pay a developer](/insights/hiring-a-developer-in-india)." },
      ],
    },
    {
      heading: "Our recommendation",
      blocks: [
        { type: "p", text: "If you are starting out, a focused business website that loads fast on a phone and makes it easy to contact you will do more than a large site nobody maintains. Add a web app when a manual process (bookings, quotes, reports, follow-ups) is costing someone hours every week." },
        { type: "p", text: "You can [open our live work](/work) to see what each kind of build looks like, or [book a free 30-minute call](/book) and we will tell you honestly which one you need, even if it is not us." },
      ],
    },
  ],
  faqs: [
    { q: "Is a very cheap website worth it?", a: "It can be, if you need a simple online presence and accept a template. Before you pay, check who owns the domain and hosting, whether you can edit the site yourself, and who fixes it when something breaks." },
    { q: "How long does a business website take?", a: "Usually 3–6 weeks, depending on the number of pages, how ready the content is and how quickly feedback comes back. You see a working prototype within 48 hours. Web applications usually take 6–16 weeks." },
    { q: "Do I have to pay every month?", a: "Not for the build. The recurring costs are the domain, hosting, email and any maintenance you choose. Our care plan is optional." },
    { q: "Do I own the website?", a: "You should, and you should get it in writing. With CubicTech the code is yours on full payment." },
  ],
};
