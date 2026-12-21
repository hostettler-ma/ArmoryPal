"use client";

import { useState } from "react";
import { DiscordPostPreview } from "@/components/discord-post-preview";
import { StorefrontIcon } from "@/components/store-link";
import {
  DEMO_EVENT,
  demoCaption,
  demoPeople,
  demoPost,
  demoReduce,
  EXAMPLE_NOW,
  EXAMPLE_TIME_ZONE,
  type DemoJoin,
} from "@/lib/discord-preview";
import { formatEventWhen } from "@/lib/events";

const WHEN = formatEventWhen(DEMO_EVENT.startsAt, EXAMPLE_TIME_ZONE, EXAMPLE_NOW);

/**
 * The landing page's demo: an example event as the ArmoryBot post (the bot's real renderer)
 * and as the app's event page, both driven by one state. Tapping Going on either side adds
 * "You" to both. No network calls; the server render is the "not going" state.
 */
export function SyncDemo() {
  const [join, setJoin] = useState<DemoJoin>(null);
  const people = demoPeople(join);

  return (
    <section aria-label="Try it: one sign-up list in Discord and in the app" className="pt-12">
      <div className="flex flex-col gap-4 rounded-container bg-accent p-4 text-accent-foreground md:gap-10 md:p-10 lg:flex-row lg:items-start lg:justify-center">
        <div className="min-w-0 lg:max-w-xl lg:flex-[1.35]">
          <p className="pb-3 text-heading-02">In your store’s Discord</p>
          <div className="text-foreground">
            <DiscordPostPreview
              message={demoPost(join)}
              timeZone={EXAMPLE_TIME_ZONE}
              now={EXAMPLE_NOW}
              onButton={(action) => setJoin((j) => demoReduce(j, action === "going" ? "discord-going" : "leave"))}
            />
          </div>
          <p aria-live="polite" className="min-h-control-lg pt-4 text-heading-02 text-balance">
            {demoCaption(join)}
          </p>
        </div>

        <div className="min-w-0 lg:max-w-sm lg:flex-1">
          <p className="pb-3 text-heading-02">In ArmoryPal</p>
          <div className="space-y-3 rounded-container bg-background p-4 text-foreground">
            <div>
              <p className="text-heading-04">{DEMO_EVENT.label}</p>
              <p className="text-heading-02">{WHEN}</p>
            </div>
            <div className="flex items-center gap-3 rounded-container border border-store/40 bg-store-bg p-3 text-store-fg">
              <span className="flex size-control-md shrink-0 items-center justify-center rounded-control bg-store text-store-icon-fg">
                <StorefrontIcon />
              </span>
              <span className="text-heading-02">{DEMO_EVENT.store.name}</span>
            </div>
            {join ? (
              <button type="button" className="btn bg-highlight text-highlight-foreground" onClick={() => setJoin(null)}>
                You’re going
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => setJoin((j) => demoReduce(j, "app-going"))}>
                I’m going
              </button>
            )}
            <p className="text-heading-02">Going ({people.length})</p>
            <ul className="card-list">
              {people.map((p) => (
                <li key={p.name} className="flex min-h-control-md items-center gap-3 py-2">
                  <span className={`min-w-0 flex-1 truncate ${p.isYou ? "font-semibold" : ""}`}>
                    {p.name}
                    {p.viaDiscord && (
                      <span className="ml-2 rounded-full border border-border px-2 text-helper font-normal text-muted">via Discord</span>
                    )}
                  </span>
                  {p.requests > 0 && (
                    <span className="shrink-0 text-body-compact text-muted">
                      {p.requests} {p.requests === 1 ? "request" : "requests"}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
