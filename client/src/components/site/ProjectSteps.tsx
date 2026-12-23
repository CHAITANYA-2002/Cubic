import { Link } from "wouter";
import { FileCheck2, Hammer, PhoneCall, Rocket } from "lucide-react";
import { useI18n } from "@/i18n";
import { StepArc } from "./StepArc";

const ICONS = [PhoneCall, FileCheck2, Hammer, Rocket] as const;

/** How a project runs: the same four steps on the home page and every service page. */
export function ProjectSteps({ title }: { title?: string }) {
  const { t } = useI18n();
  const { eyebrow, title: homeTitle, steps } = t.home.process;
  return (
    <StepArc
      eyebrow={eyebrow}
      title={title ?? homeTitle}
      steps={steps}
      icons={ICONS}
      action={<Link href="/book" className="btn btn-primary btn-lg">{t.common.cta.bookCall}</Link>}
    />
  );
}
