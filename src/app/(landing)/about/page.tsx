import type { Metadata } from "next";
import Link from "next/link";
import { CoverageChip } from "@/components/coverage-chip";
import { FanNotice } from "@/components/fan-notice";
import { SyncDemo } from "@/components/landing/sync-demo";
import { PitchDot } from "@/components/pitch-dot";
import { StorefrontIcon } from "@/components/store-link";
import { armoryBotInviteUrl, ARMORYBOT_GUIDE_PATH } from "@/lib/armorybot";
import { LANDING_HEADLINE } from "@/lib/landing";
import { CONTACT_EMAIL } from "@/lib/site";

const INTRO =
  "Missing a few cards for this week’s Flesh and Blood Armory? Ask on ArmoryPal, and someone who’s going brings them. ArmoryBot does the sign-ups in your store’s Discord.";

export const metadata: Metadata = {
  title: { absolute: "ArmoryPal" },
  description: INTRO,
  // Signed-out visitors see this page at "/" (the middleware rewrites it).
  alternates: { canonical: "/" },
};

/** Google sign-in is offered only once configured (same flag as the login page). */
const SIGN_IN_WITH = process.env.NEXT_PUBLIC_ENABLE_GOOGLE_LOGIN === "true" ? "Discord or Google" : "Discord";

/** One width for every section; the ArmoryBot band's background runs edge to edge around it. */
const CONTAINER = "mx-auto w-full max-w-landing px-4";
/** Primary and secondary buttons: full width on phones, sized to the label from md up. */
const CTA = "btn md:w-auto md:px-6";
/** Sections are linked from the bar; leave room for it when jumping. */
const SECTION = "scroll-mt-16 pt-16 md:pt-24";

/**
 * The landing page: shown at "/" to signed-out visitors and at /about to everyone. Explains
 * ArmoryPal and ArmoryBot. Approved design: docs/landing-mockup.html.
 */
export default function LandingPage() {
  return (
    <>
      <main id="top" className={CONTAINER}>
        <section className="grid gap-x-16 gap-y-6 pt-16 lg:grid-cols-2 lg:items-end">
          <h1 className="text-display-01 text-balance md:text-display-02">{LANDING_HEADLINE}</h1>
          <div className="space-y-6">
            <p className="text-body text-muted">{INTRO}</p>
            <div className="flex flex-col gap-3 md:flex-row md:flex-wrap">
              <Link href="/stores" className={`${CTA} btn-primary`}>
                Find your store
              </Link>
              <AddBotButton className={`${CTA} btn-secondary`} />
            </div>
            <p className="text-body-compact text-muted">Free. Sign in with {SIGN_IN_WITH}.</p>
          </div>
        </section>

        <SyncDemo />

        <section id="borrow" aria-labelledby="borrow-title" className={SECTION}>
          <h2 id="borrow-title" className="pb-3 text-heading-05">
            How to borrow cards on ArmoryPal
          </h2>
          <p className="max-w-xl pb-10 text-muted">
            Only players going to the event can ask or offer, so whoever says they’ll bring it will be in the room.
          </p>
          <ol className="grid gap-x-8 gap-y-10 md:grid-cols-3">
            <Step
              title="Jordan is two cards short"
              body="Jordan adds Snatch to the event, or pastes a whole list at once. Everyone going sees what’s needed."
            >
              <RequestPicture coverage="open" action={<span className={`${PICTURE_BUTTON} bg-accent text-accent-foreground`}>I’ll bring it</span>} />
            </Step>
            <Step
              title="Alex has two spare"
              body="Alex taps “I’ll bring it”. The request shows as covered right away, so nobody else packs the same cards."
            >
              <RequestPicture
                coverage="covered"
                action={<span className={`${PICTURE_BUTTON} border-2 border-accent-soft text-foreground`}>Bringing 2</span>}
              />
            </Step>
            <Step
              title="Thursday, Alex packs"
              body="The checklist says what to bring and who it’s for. If Alex can’t make it, Jordan gets a notification."
            >
              <div className="card min-h-32">
                <p className="pb-2 text-heading-02">Cards I’m bringing</p>
                <div className="flex min-h-control-lg items-center gap-3 border-t border-border">
                  <PitchDot color="Red" />
                  <span className="flex-1">2× Snatch (Red)</span>
                  <span className="text-body-compact text-muted">for Jordan</span>
                </div>
              </div>
            </Step>
          </ol>
        </section>
      </main>

      <section id="bot" aria-labelledby="bot-title" className="band mt-16 scroll-mt-16 py-12 md:mt-24 md:py-20">
        <div className={`${CONTAINER} grid gap-x-20 gap-y-12 md:grid-cols-2`}>
          <div className="space-y-6">
            <h2 id="bot-title" className="text-heading-05 text-balance">
              ArmoryBot runs the sign-up post for you
            </h2>
            <p className="text-band-muted">
              Before each Armory, it posts the event in the channel you pick and keeps that post up to date. You choose
              the day and time.
            </p>
            <dl className="space-y-4">
              <BotFact term="No account needed to sign up">
                Anyone in the channel can tap Going. Only asking for cards takes a free account.
              </BotFact>
              <BotFact term="Updates within seconds">
                New sign-ups, card requests, votes, and moved or cancelled events.
              </BotFact>
              <BotFact term="Doesn’t read your messages">It only posts, edits its own posts and answers its commands.</BotFact>
            </dl>
          </div>
          <div className="space-y-6 self-start rounded-container bg-band-panel p-6">
            <h3 className="text-heading-03">Set it up in three steps</h3>
            <ol className="list-decimal space-y-4 pl-6 marker:text-band-muted">
              <li className="pl-2">
                <b className="font-semibold">Add the bot</b>
                <br />
                <span className="text-band-muted">You need Manage Server in your Discord.</span>
              </li>
              <li className="pl-2">
                <b className="font-semibold">Link your store</b>
                <br />
                <span className="text-band-muted">In the channel for event posts, type:</span>
                <br />
                <code className="mt-2 inline-block rounded-control bg-band-bg px-3 py-2 font-mono text-body-compact">
                  <span className="text-band-link">/armory link-store</span> Dragonfire Games
                </code>
              </li>
              <li className="pl-2">
                <b className="font-semibold">Tell your players</b>
                <br />
                <span className="text-band-muted">The next Armory posts itself.</span>
              </li>
            </ol>
            <div className="flex flex-col gap-x-6 gap-y-3 md:flex-row md:flex-wrap md:items-center">
              <AddBotButton className={`${CTA} btn-primary`} />
              <Link
                href={ARMORYBOT_GUIDE_PATH}
                className="inline-flex min-h-control-lg items-center text-label text-band-link underline hover:no-underline"
              >
                Read the full guide
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className={CONTAINER}>
        <section id="stores" aria-labelledby="stores-title" className={`${SECTION} grid items-center gap-x-20 gap-y-10 md:grid-cols-2`}>
          <div className="space-y-4 md:order-2">
            <h2 id="stores-title" className="text-heading-05">
              Run a store? Know who’s coming
            </h2>
            <p className="text-muted">
              Your weekly Armory is created for you. See how many are going before the night, let players vote on the
              format, and move or cancel an event from your phone. Players get told, and the Discord post changes too.
            </p>
            <p className="text-muted">Add one-off events, and link GEM and tickets where players already look.</p>
          </div>
          <div className="rounded-container border border-store/40 bg-store-bg p-6 text-store-fg md:order-1">
            <div className="flex items-center gap-3 pb-3">
              <span className="flex size-control-md shrink-0 items-center justify-center rounded-control bg-store text-store-icon-fg">
                <StorefrontIcon />
              </span>
              <p className="flex-1 text-heading-03">Dragonfire Games</p>
              <span className="text-body-compact">Upcoming</span>
            </div>
            <ul className="divide-y divide-border rounded-control bg-surface px-4 text-foreground">
              {STORE_EVENTS.map((e) => (
                <li key={e.when} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-heading-02">{e.label}</p>
                    <p className="text-body-compact text-muted">{e.when}</p>
                  </div>
                  <span className="shrink-0 text-body-compact text-muted">{e.going}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="faq-title" className={`${SECTION} grid gap-x-20 gap-y-6 md:grid-cols-3`}>
          <h2 id="faq-title" className="text-heading-05">
            Questions
          </h2>
          <div className="border-t border-border md:col-span-2">
            <Question q="What’s an Armory?" open>
              The casual weekly Flesh and Blood event many stores run.
            </Question>
            <Question q="Is it free?">Yes, both ArmoryPal and ArmoryBot, for players and stores.</Question>
            <Question q="Do I need an account?">
              Not to tap Going in Discord. To use the app, ask for cards or bring some, sign in with {SIGN_IN_WITH}.
            </Question>
            <Question q="My store isn’t listed. What now?">
              Email its name, city and Armory night to{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className="link">
                {CONTACT_EMAIL}
              </a>
              .
            </Question>
            <Question q="Is there an app to install?">
              It runs in your browser. Use Add to Home Screen on iPhone or Install on Android to open it like any other
              app.
            </Question>
            <Question q="Is this an official Flesh and Blood app?">
              No. It’s a fan project, not affiliated with Legend Story Studios.
            </Question>
          </div>
        </section>

        <section
          aria-labelledby="final-title"
          className="flex flex-col gap-6 pt-16 pb-16 md:flex-row md:flex-wrap md:items-center md:justify-between md:pt-24"
        >
          <h2 id="final-title" className="text-heading-05">
            See who’s going this week
          </h2>
          <Link href="/stores" className={`${CTA} btn-primary`}>
            Find your store
          </Link>
        </section>

        <div className="pb-8">
          <FanNotice />
        </div>
      </div>
    </>
  );
}

/**
 * The bot's invite link, opened in a new tab. Without NEXT_PUBLIC_DISCORD_CLIENT_ID there's no
 * invite link, so it goes to the setup guide instead.
 */
function AddBotButton({ className }: { className: string }) {
  const inviteUrl = armoryBotInviteUrl(process.env.NEXT_PUBLIC_DISCORD_CLIENT_ID);
  return inviteUrl ? (
    <a href={inviteUrl} target="_blank" rel="noopener noreferrer" className={className}>
      Add ArmoryBot to Discord
    </a>
  ) : (
    <Link href={ARMORYBOT_GUIDE_PATH} className={className}>
      Add ArmoryBot to Discord
    </Link>
  );
}

/** The example store's events in "For stores" (made-up, like the rest of the page's examples). */
const STORE_EVENTS = [
  { label: "Thursday Armory", when: "Thu, Nov 26 · Classic Constructed", going: "6 going" },
  { label: "Thursday Armory", when: "Thu, Dec 3 · Players are voting", going: "2 going" },
  { label: "Draft night", when: "Sat, Dec 5 · One-off event", going: "4 going" },
];

/** A button drawn inside a picture: looks like the app's, but isn't one. */
const PICTURE_BUTTON = "inline-flex min-h-control-md items-center rounded-control px-3 text-heading-01";

function Step({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <li className="space-y-4">
      {children}
      <div className="space-y-1">
        <h3 className="text-heading-03">{title}</h3>
        <p className="text-muted">{body}</p>
      </div>
    </li>
  );
}

/** Jordan's request for Snatch, as the Requests tab shows it. */
function RequestPicture({ coverage, action }: { coverage: "open" | "covered"; action: React.ReactNode }) {
  return (
    <div className="card min-h-32">
      <div className="flex items-start gap-3">
        <span className="pt-1">
          <PitchDot color="Red" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-heading-02">Snatch (Red)</p>
          <p className="text-body-compact text-muted">for Jordan</p>
        </div>
        <CoverageChip request={{ coverage, quantity: 2, pledged: coverage === "covered" ? 2 : 0 }} />
      </div>
      <div className="flex justify-end pt-3">{action}</div>
    </div>
  );
}

function BotFact({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-heading-02">{term}</dt>
      <dd className="text-band-muted">{children}</dd>
    </div>
  );
}

function Question({ q, open = false, children }: { q: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="border-b border-border">
      <summary className="interactive cursor-pointer py-4 text-heading-02">{q}</summary>
      <p className="pb-4 text-muted">{children}</p>
    </details>
  );
}
