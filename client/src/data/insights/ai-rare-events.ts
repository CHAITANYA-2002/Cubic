import type { Article } from "./types";

export const aiRareEvents: Article = {
  slug: "ai-for-rare-events",
  title: "99.9% accurate and completely useless: how we build AI for rare events",
  description: "Fraud, landslides and failures are rare. Why accuracy misleads, how we rank instead, and the two testing traps we caught in our own models.",
  excerpt: "When one payment in a thousand matters, a model that never raises an alarm scores 99.9%. What we measure instead, with real numbers from two of our builds.",
  topic: "AI",
  published: "2026-12-07",
  service: "ai-solutions",
  cover: { src: "/images/work/aml-sentinel.webp", alt: "The AML Sentinel Power BI report, showing where money-laundering risk sits across payment channels." },
  takeaways: [
    "When the thing you are looking for is rare, accuracy is the wrong score. A model that never raises an alarm can be 99.9% accurate.",
    "Ask a better question: with the hours my team has, how many real cases does this put in front of them?",
    "Most AI that looks brilliant in a demo has a testing mistake in it. We found two in our own work, and the honest numbers were lower.",
  ],
  sections: [
    {
      heading: "The best model is the one that never raises an alarm",
      blocks: [
        { type: "p", text: "Imagine a bank's compliance team. Every day, about 450,000 payments flow through the bank, and the team has time to open roughly 500 of them. That is about one payment in every 900. Somewhere in the pile, roughly 500 of them are money laundering. The team's whole job comes down to one question: **which 500 do we open first?**" },
        { type: "p", text: "Now imagine a vendor pitches a model that is 99.89% accurate. It sounds excellent. Here is how to build it in one line of code: label every payment as normal. Because laundering is so rare, a model that never flags anything is right 99.89% of the time. It also catches nothing at all." },
        { type: "figure", src: "/images/insights/rare-haystack.svg", alt: "A grid of 1,000 grey dots with one gold dot circled, showing that about one payment in a thousand is laundering.", caption: "In the dataset we used, 5,177 of 5,078,345 payments are labelled as laundering, or about 1 in 981. Any score that rewards saying “normal” will look brilliant." },
        { type: "quote", text: "When the thing you are hunting is rare, a high accuracy score tells you almost nothing." },
        { type: "p", text: "This is not just a banking problem. Fraud, defective parts, machine breakdowns, patients who need urgent follow-up and landslides all share it. The event you care about is rare, missing it is expensive, and the people who act on the model have a fixed amount of time. This article walks through how we build for that situation, using two of our own projects: **AML Sentinel**, which ranks payments for an anti-money-laundering team, and **Slopewatch**, which ranks where landslides are most likely in the Indian Himalaya. Both are lab builds with the full code and write-ups on [our work page](/work)." },
      ],
    },
    {
      heading: "Stop asking “is it right?” and ask “what do I open first?”",
      blocks: [
        { type: "p", text: "The fix starts with the question, not the model. A compliance team, a fraud desk or a field crew does not need a yes-or-no answer for every item. It needs a **ranked list**: the riskiest items at the top, so the limited hours go where they are most likely to matter." },
        { type: "p", text: "So we never ask whether a model is accurate. We ask three plainer questions, and they map to three technical measures:" },
        {
          type: "list",
          items: [
            "**If we open the top 100, how many are real?** This is precision at the top of the list. In AML Sentinel, 92 of the top 100 were real cases.",
            "**With the alerts we can afford, how many cases do we catch?** This is recall at a fixed budget, and it is the number a manager should care about most.",
            "**How good is the ranking overall?** This is PR-AUC, the area under the precision-recall curve. Random guessing scores about the base rate, so here about 0.001.",
          ],
        },
        { type: "p", text: "You will often see another score, ROC-AUC, in vendor slides. AML Sentinel scored 0.977 on it, which sounds nearly perfect. Yet across the first 1,500 alerts, about two in three were still false alarms. ROC-AUC rewards a model for correctly ignoring millions of easy, normal payments, and on rare problems there are millions of those. It flatters. We report it, but we never decide on it." },
      ],
    },
    {
      heading: "Case study 1: AML Sentinel and the 0.1% problem",
      blocks: [
        { type: "p", text: "AML Sentinel was built on IBM's AMLworld benchmark: 5,078,345 synthetic payments over 18 days, across seven payment channels and 15 currencies. The data is simulated, which matters for one reason: unlike in a real bank, we know exactly which payments were laundering, so we can score the model honestly. It also means the numbers below describe a benchmark, not a real bank's results." },
        { type: "h3", text: "What the data said before any AI" },
        { type: "p", text: "Before training anything, we explored the data. One finding reshaped the whole project. **ACH transfers were 12% of payments but 87% of labelled laundering.** Cheques, at 37% of the volume, held only 6% of it. Payments that crossed borders were 3.3 times more likely to be laundering than payments within one country." },
        { type: "p", text: "Then we tested the obvious approach: a textbook checklist of 11 red flags, the kind found in compliance manuals. Over three test days it found **zero** cases in its top 1,500 alerts. A simple points rule built from what the data actually showed found 13. Rules written from the data beat rules written from habit, and that comparison set the bar for the model." },
        { type: "h3", text: "How the model works, in plain terms" },
        {
          type: "list",
          items: [
            "**Learn from the past only.** The model trains on days 1 to 7 and is tested on days 8 to 10, the way it would run in real life: today's alerts, scored by a model built yesterday.",
            "**Keep every rare example.** For training, we kept every laundering payment and one in 50 normal ones. This shifts the training mix from about 1 in 1,000 to about 4 in 100, so the model sees enough of what it must find.",
            "**Describe each payment with 23 signals** in four groups: the payment itself, warning flags, who is involved, and each account's history, such as how many counterparties the sender has had before.",
            "**Use a gradient-boosting model** (scikit-learn's HistGradientBoostingClassifier) with no tuning at all, plus a logistic regression as a sanity check. The output is a ranking score, not a probability, because ranking is the job.",
          ],
        },
        { type: "h3", text: "The result, in analyst hours" },
        { type: "figure", src: "/images/insights/rare-cases-found.svg", alt: "Bar chart: the model found 509 cases in 1,500 alerts, the data-built rule 13, random sampling 1.7 expected and the textbook checklist 0.", caption: "Same 1,500 alerts, same team. The model put 509 real cases in front of analysts; the best rule found 13." },
        { type: "p", text: "To make the result useful to a manager, we translated it into time. Assuming 20 minutes to review an alert, 1,500 alerts cost about 500 analyst hours. With the model, that is **about one hour per real case**. With the best rule, it is 38.5 hours per case. With random sampling, about 300." },
        { type: "p", text: "Those time figures are assumptions, and we label them that way in the write-up. The ranking numbers are measured. The honest limits matter too: precision is 92% in the top 100 but 34% across all 1,500 alerts, and about two thirds of the labelled laundering in the test days was still not in the top 1,500. A good ranking makes a fixed team far more effective. It does not make the problem disappear." },
      ],
    },
    {
      heading: "Two traps that made our model look better, or worse, than it was",
      blocks: [
        { type: "p", text: "Every rare-event project we have built had at least one moment where the numbers looked wrong. Usually, the testing was wrong, not the model. These two are the most common, and both are easy to miss in a demo." },
        { type: "figure", src: "/images/insights/rare-two-traps.svg", alt: "Two pairs of bars. Trap 1: PR-AUC 0.78 on a trimmed test set against 0.30 on the full set. Trap 2: 0.11 with inconsistent history against 0.30 with point-in-time history.", caption: "The same scores, measured three ways. Only the gold bars are honest." },
        { type: "h3", text: "Trap 1: testing on a trimmed sample" },
        { type: "p", text: "Trimming the normal payments helps training. It is tempting to trim the test set the same way, because it runs faster. When we did, PR-AUC jumped from 0.30 to 0.78 with exactly the same model. Trimming had raised the share of laundering in the test set 43-fold, so the ranking looked far better than it would ever be in a real day of payments." },
        { type: "p", text: "**The rule we follow now: the test set is never sampled.** It must look like a real day, rare cases and all." },
        { type: "h3", text: "Trap 2: history that knew the future" },
        { type: "p", text: "Signals like “how many counterparties has this sender had?” depend on when you ask. In an early version, the training data counted history across the whole training week, while the test data counted only the past. The model learned from information it would never have at decision time." },
        { type: "p", text: "Usually this kind of leak makes a model look too good. Here it made it worse, because training and testing no longer matched. When we rebuilt every signal strictly as of the moment of each payment, PR-AUC rose from 0.11 to 0.30 and precision in the top 100 rose from 59% to 92%. We then ran three controls: with the labels shuffled, the score dropped to chance (0.0014), and on different dates it held at 0.26." },
        { type: "quote", text: "If a number in an AI demo surprises you, ask how the test was built before you ask how the model was built." },
      ],
    },
    {
      heading: "Case study 2: Slopewatch, where rare means 1 in 48,000",
      blocks: [
        { type: "p", text: "Landslides are rarer still. Slopewatch covers the Indian Himalaya on an 11 km grid, using NASA's landslide catalogue, satellite elevation data, daily weather from Open-Meteo and OpenStreetMap. Across 10 years of daily cells, there is **about one landslide per 48,000 cell-days**. A model that always says “no landslide” is 99.998% accurate, so Slopewatch does not compute accuracy at all." },
        { type: "p", text: "The same ideas apply, with harder data:" },
        {
          type: "list",
          items: [
            "**Case-control sampling.** Every recorded landslide is kept, and each is paired with six “no landslide” examples from the same place on other days, from other places on the same day, and from the background.",
            "**An exclusion zone.** Any candidate within 15 km and 2 days of a recorded landslide is thrown out rather than labelled “safe”, because the catalogue is incomplete and a nearby unrecorded slide is likely.",
            "**Time-blocked testing.** The model trains on years up to 2013, is tuned on 2014 and tested on the years after. A second test leaves out one whole Himalayan region at a time.",
            "**A cost-based alarm level.** Missing a landslide is treated as 20 times worse than a wasted field visit, and the threshold is set from that, not at 50%.",
          ],
        },
        { type: "figure", src: "/images/insights/rare-recall-budget.svg", alt: "Bar chart of Slopewatch recall at budget: top 1% of cells catches 2% of landslide days, top 5% catches 13%, top 10% catches 28.7%, top 20% catches 46%.", caption: "Recall at budget for the shipped XGBoost model. A field team that visits the top 10% of cells covers 28.7% of real landslide days." },
        { type: "p", text: "These numbers are modest, and we publish them that way. Daily rainfall cannot see a two-hour cloudburst, and the landslide catalogue has a median location error of 10 km. The useful result is not a perfect forecast. It is a ranked map that tells a field team where to go first, and an honest statement of how often that list will be right." },
        { type: "h3", text: "The confounder that almost fooled us" },
        { type: "p", text: "In an early version, the single most important signal was elevation. That looked like a discovery until we checked the samples: the “no landslide” examples sat at a median of 4,479 m, the real landslides at 1,433 m. The model had learned that high, empty mountains rarely appear in landslide news, not anything about slopes or rain. Once the controls were matched to the same elevation bands, rainfall and soil moisture took over as the leading signals, which is what the physics says should happen." },
      ],
    },
    {
      heading: "A checklist before you buy or build AI for rare events",
      blocks: [
        { type: "p", text: "You do not need to read code to ask these. They work on a vendor pitch, an internal project or our own proposals:" },
        {
          type: "list",
          ordered: true,
          items: [
            "**What is the base rate?** How many of every 1,000 items are the thing you care about? If nobody knows, stop there.",
            "**How many alerts can my team handle per day?** That budget should shape the whole design.",
            "**Out of the top N alerts, how many were real?** Ask for N equal to your real daily capacity.",
            "**Was the model tested on later dates than it trained on?** A random split lets the future leak into the past.",
            "**Was the test set trimmed or balanced?** If yes, the scores are inflated.",
            "**What does a simple rule score on the same test?** If the AI cannot beat a rule built from the data, use the rule.",
            "**What does it miss?** Any honest report states how many real cases fell outside the budget.",
          ],
        },
        { type: "p", text: "If you are sitting on transaction, claims, maintenance or support data and suspect the important cases are buried in it, this is the kind of work our [AI solutions](/services/ai-solutions) line does. A good first step is the one-week Diagnostic: we measure your base rate and your team's capacity, then tell you honestly whether a model, a rule or neither is the right answer." },
        { type: "prices", offers: ["diagnostic", "ai"] },
      ],
    },
  ],
  faqs: [
    { q: "Is AML Sentinel used by a real bank?", a: "No. It is a lab build on IBM's synthetic AMLworld benchmark, so every number describes that dataset. The method (ranking against a fixed review budget, time-based testing and point-in-time features) is what carries over to real data." },
    { q: "Why not just use accuracy with a balanced test set?", a: "Because your real data is not balanced. A balanced or trimmed test set inflates every score. In our case, it raised PR-AUC from 0.30 to 0.78 for the same model." },
    { q: "Do I need millions of records?", a: "Not always, but you need enough of the rare cases. Slopewatch's learning curve showed that four times more training data added only 0.031 PR-AUC, so better signals mattered more than more rows. We check this early, before a build is priced." },
    { q: "Can a rule-based system be better than AI?", a: "Sometimes, and it is cheaper to run and easier to explain. That is why every model we build is compared against a rule written from the same data. In AML Sentinel, a textbook checklist found nothing and a data-built rule found 13 cases; the model found 509." },
  ],
};
