import { useEffect, useRef, useState } from "react";
import { Laptop, Smartphone, X } from "lucide-react";
import type { Project } from "@/data/work";
import { useI18n } from "@/i18n";
import { LiveLink } from "./ProjectCard";

type Device = "laptop" | "phone";

/**
 * One of our own demos, running inside the page. Loads only when opened. The frame is sandboxed: it can run
 * and keep its own state, but it cannot navigate this page.
 */
export function LivePlayer({ project, onClose }: { project: Project; onClose: () => void }) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const [device, setDevice] = useState<Device>("laptop");
  const [ready, setReady] = useState(false);
  const devices = [{ id: "laptop", Icon: Laptop, label: t.work.laptop }, { id: "phone", Icon: Smartphone, label: t.work.phone }] as const;

  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      node?.close();
    };
  }, []);

  return (
    <dialog ref={dialog} className="player" aria-labelledby="player-title" onClose={onClose} onClick={(event) => event.target === dialog.current && onClose()}>
      <div className="player-box">
        <header className="player-bar">
          <div className="min-w-0">
            <h2 id="player-title" className="truncate text-lg font-semibold tracking-tight t-primary">{project.name}</h2>
            <p className="player-mission"><strong>{t.work.tryThis}:</strong> {t.work.projects[project.slug].tryThis}</p>
          </div>
          <div className="player-tools">
            <div className="player-devices" role="group">
              {devices.map(({ id, Icon, label }) => (
                <button key={id} type="button" aria-pressed={device === id} aria-label={label} title={label} onClick={() => setDevice(id)}><Icon className="h-[1.15rem] w-[1.15rem]" aria-hidden="true" /></button>
              ))}
            </div>
            <LiveLink project={project} className="hidden text-sm sm:inline-flex" />
            <button type="button" className="player-close" aria-label={t.work.close} onClick={onClose}><X className="h-5 w-5" aria-hidden="true" /></button>
          </div>
        </header>
        <div className={`player-screen is-${device} ${ready ? "is-ready" : ""}`}>
          <img src={project.image} alt="" aria-hidden="true" />
          <iframe
            src={project.liveUrl}
            title={project.name}
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            referrerPolicy="strict-origin-when-cross-origin"
            onLoad={() => setReady(true)}
          />
        </div>
      </div>
    </dialog>
  );
}
