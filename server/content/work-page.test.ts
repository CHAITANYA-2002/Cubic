import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EMBED_HOSTS, projects, projectsFor, SERVICE_LINES } from "../../client/src/data/work";

describe("work page", () => {
  it("has the full-page picture for every card that scrolls", () => {
    for (const { image } of projects.filter((project) => project.tall)) {
      const file = image.replace(".webp", "-tall.webp");
      expect(existsSync(join("client/public", file)), file).toBe(true);
    }
  });
  it("only plays our own demos, from hosts the site's security policy allows", () => {
    const embedded = projects.filter((project) => project.embed);
    expect(embedded.length).toBeGreaterThan(0);
    for (const project of embedded) {
      expect(project.kind, project.slug).not.toBe("client");
      expect(EMBED_HOSTS, project.slug).toContain(new URL(project.liveUrl).origin);
    }
  });
  it("gives every project a colour and every service at least one build", () => {
    projects.forEach((project) => expect(project.tint, project.slug).toMatch(/^#[0-9a-f]{6}$/));
    SERVICE_LINES.forEach((line) => expect(projectsFor(line.id).length, line.id).toBeGreaterThan(0));
  });
});
