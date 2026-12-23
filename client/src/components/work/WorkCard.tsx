import { useState, type CSSProperties } from "react";
import { Play } from "lucide-react";
import { CheckList, Fold } from "@/components/site/blocks";
import type { Project } from "@/data/work";
import { useI18n } from "@/i18n";
import { KindBadge, LiveLink } from "./ProjectCard";

/** "Aria — AI front desk" → the name, and what it is. */
const splitName = (name: string) => {
  const [title, ...rest] = name.split(" — ");
  return { title, kind: rest.join(" — ") };
};

/**
 * One build on a panel in its own colour. Under the mouse, the page inside the window scrolls from top to
 * bottom. That long picture loads on the first hover only, so phones never download it.
 */
export function WorkCard({ project, wide, eager, onPlay }: { project: Project; wide: boolean; eager: boolean; onPlay: (project: Project) => void }) {
  const { t } = useI18n();
  const copy = t.work.projects[project.slug];
  const { title, kind } = splitName(project.name);
  const [visited, setVisited] = useState(false);
  const [ready, setReady] = useState(false);
  const small = project.image.replace(".webp", "-640.webp");

  return (
    <article id={project.slug} className={`work-card reveal ${wide ? "is-wide" : ""}`} style={{ "--tint": project.tint } as CSSProperties}>
      <div className="work-panel" onPointerEnter={(event) => event.pointerType === "mouse" && setVisited(true)}>
        <div className="work-panel-top">
          <div>
            <h2>{title}</h2>
            <p>{kind || copy.sector}</p>
          </div>
          <KindBadge kind={project.kind} />
        </div>
        <a href={project.liveUrl} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden="true" className="work-window">
          <img
            src={small}
            srcSet={`${small} 640w, ${project.image} 1280w`}
            sizes={wide ? "(min-width: 1024px) 720px, 86vw" : "(min-width: 768px) 520px, 86vw"}
            width={1280}
            height={800}
            alt=""
            loading={eager ? "eager" : "lazy"}
            decoding="async"
          />
          {project.tall && visited && (
            <img src={project.image.replace(".webp", "-tall.webp")} alt="" className={`work-tall ${ready ? "is-ready" : ""}`} onLoad={() => setReady(true)} />
          )}
        </a>
      </div>
      <p className="mt-5 leading-relaxed t-secondary">{copy.summary}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
        {project.embed && (
          <button type="button" className="work-play" onClick={() => onPlay(project)}><Play className="h-4 w-4" aria-hidden="true" />{t.work.tryHere}<span className="sr-only"> — {project.name}</span></button>
        )}
        <LiveLink project={project} />
      </div>
      <Fold title={t.work.details} className="mt-3">
        <p>{copy.problem}</p>
        <CheckList items={copy.built} className="mt-5" />
        <p className="mt-5"><span className="font-semibold t-primary">{t.work.tryThis}:</span> {copy.tryThis}</p>
        <p className="mt-5 text-sm t-muted" dir="ltr">{project.stack.join(" · ")}</p>
      </Fold>
    </article>
  );
}
