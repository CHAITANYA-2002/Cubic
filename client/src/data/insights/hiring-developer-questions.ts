import type { Article } from "./types";

export const hiringDeveloperQuestions: Article = {
  slug: "hiring-a-developer-in-india",
  title: "Hiring a developer or agency in India? 10 questions to ask before you pay",
  description: "Ten questions that separate a reliable developer from an expensive lesson: live proof, who builds it, fixed price, payments, ownership and life after launch.",
  excerpt: "Most software projects that go wrong were set up to go wrong at the start. Ten questions to ask, and the red flags that mean walk away.",
  topic: "Hiring",
  published: "2026-12-03",
  service: "web-development",
  cover: { src: "/images/photos/code-laptop.webp", alt: "Code open in an editor on a laptop." },
  art: "contract",
  takeaways: [
    "Ask to open live work, not screenshots.",
    "Never pay 100% upfront. Tie payments to milestones you can see.",
    "Get ownership, the warranty and support after launch in writing before you start.",
  ],
  sections: [
    {
      heading: "Why software projects go wrong",
      blocks: [
        { type: "p", text: "The stories are familiar: the developer stopped replying, the site was “90% done” for four months, the price doubled halfway, or the business discovered it did not own its own website. Very few of these are bad luck. Almost all of them start with a vague scope, a large upfront payment and no access to the work." },
        { type: "p", text: "These ten questions take half an hour to ask. They will tell you more than any portfolio." },
      ],
    },
    {
      heading: "The 10 questions",
      blocks: [
        { type: "h3", text: "1. Can I open something live that you built?" },
        { type: "p", text: "Not a screenshot or a Behance mock-up, but a working link you can open on your phone and click through. For us, that is [our work page](/work), where every project opens live." },
        { type: "h3", text: "2. Who will actually build it?" },
        { type: "p", text: "Many agencies sell the project and pass it to a subcontractor you never meet. Ask who writes the code and whether you can talk to them directly." },
        { type: "h3", text: "3. Is the price fixed, and what exactly does it include?" },
        { type: "p", text: "You want one number in writing, with the pages, features and deliverables listed. An hourly rate with no cap is a blank cheque." },
        { type: "h3", text: "4. How are the payments split?" },
        { type: "p", text: "Payments should follow visible progress. Ours are 40% to start, 30% at the midpoint and 30% on delivery." },
        { type: "h3", text: "5. Who owns the code, the domain and the accounts?" },
        { type: "p", text: "The domain, hosting and app-store accounts should be in your name, and the code should be yours on full payment. Get it in the contract." },
        { type: "h3", text: "6. Where can I see progress?" },
        { type: "p", text: "Weekly updates, a link to the work in progress, or a project portal. If you only hear from the developer when an invoice is due, that is a warning sign." },
        { type: "h3", text: "7. What happens if something breaks after launch?" },
        { type: "p", text: "Ask for a defect warranty period (ours is 30 days) and a written answer on what support costs after that." },
        { type: "h3", text: "8. What happens if I want changes halfway?" },
        { type: "p", text: "Changes are normal. What matters is that each one is priced and agreed in writing before the work is done, not discovered on the final invoice." },
        { type: "h3", text: "9. How will people find it, and how will we measure it?" },
        { type: "p", text: "A website nobody visits is a cost. Ask what search setup and analytics are included, and what “SEO” actually means in the quote." },
        { type: "h3", text: "10. What do you need from me, and by when?" },
        { type: "p", text: "Most delays come from waiting on content, logins and feedback. A good developer tells you exactly what they need, up front." },
      ],
    },
    {
      heading: "Red flags: walk away if you see these",
      blocks: [
        {
          type: "list",
          items: [
            "They ask for 100% upfront.",
            "They cannot show a single live link.",
            "They promise “unlimited revisions” without a written scope.",
            "They will not put the domain or code in your name.",
            "The price changes after you have agreed it, with no change request.",
            "You cannot reach the person who is building it.",
          ],
        },
      ],
    },
    {
      heading: "Freelancer, agency or studio?",
      blocks: [
        { type: "p", text: "A freelancer is usually cheapest and you talk to the builder, but you depend on one person's availability. A large agency has more people and more process, and you usually pay for the layers. A small studio sits in between: you work directly with the person who builds, with written process around them." },
        { type: "p", text: "Whichever you choose, ask the ten questions. If you want to see how we answer them, [read how we work](/about) or [book a free 30-minute call](/book). And if you need an NDA before sharing details, send it over and we will sign it first." },
      ],
    },
  ],
  faqs: [
    { q: "How much should I pay upfront?", a: "A share that starts the work, not the whole price. Ours is 40%, with the rest at the midpoint and on delivery." },
    { q: "Should I sign a contract for a small website?", a: "Yes. Even a one-page agreement covering scope, price, payments, timeline and ownership prevents most disputes." },
    { q: "What if the developer disappears?", a: "If the code, domain and hosting are in your name, another developer can take over. That is why ownership matters more than any promise." },
  ],
};
