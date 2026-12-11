import { useEffect, useRef, useState } from "react";

const PHONE_QUERY = "(max-width: 640px)";

function useViewportHeight() {
  const [height, setHeight] = useState(() => (typeof window !== "undefined" ? window.innerHeight : 900));
  useEffect(() => {
    const update = () => setHeight(window.innerHeight);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return height;
}

function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener("change", update);
    return () => list.removeEventListener("change", update);
  }, [query]);
  return matches;
}
import { colors, radius, shadow, spacing, type } from "madden-tokens/design";
import { scorePool } from "./engine/score-pool.js";
import { rxSkin } from "./engine/rx-skin.js";

const tokenStyle = {
  "--ground": colors.surface.bg.light,
  "--surface": colors.surface.surface.light,
  "--surface-raised": colors.surface.surfaceElevated.light,
  "--text": colors.text.primary.light,
  "--muted": colors.text.muted.light,
  "--dim": colors.text.dim.light,
  "--border": colors.border.border.light,
  "--border-soft": colors.border.soft.light,
  "--danger": colors.semantic.danger.light,
  "--success": colors.semantic.success.light,
  "--success-border": colors.semantic.success.lightStrong,
  "--success-marker": colors.palette[0],
  "--accent": __TRIAGE_ACCENT__,
  "--accent-on-light": __TRIAGE_ACCENT_ON_LIGHT__,
  "--accent-ink": colors.text.onBrand.light,
  "--space-1": `${spacing.xs}px`,
  "--space-2": `${spacing.sm}px`,
  "--space-3": `${spacing.md}px`,
  "--space-4": `${spacing.lg}px`,
  "--space-5": `${spacing.xl}px`,
  "--space-6": `${spacing["2xl"]}px`,
  "--space-7": `${spacing["3xl"]}px`,
  "--font-xs": `${type.size.sm}px`,
  "--font-sm": `${type.size.sm}px`,
  "--font-base": `${type.size.base}px`,
  "--font-lg": `${type.size.lg}px`,
  "--font-xl": `${type.size.xl}px`,
  "--font-2xl": `${type.size["2xl"]}px`,
  "--font-3xl": `${type.size["3xl"]}px`,
  "--radius-sm": `${radius.sm}px`,
  "--radius-md": `${radius.md}px`,
  "--radius-lg": `${radius.lg}px`,
  "--radius-xl": `${radius.xl}px`,
  "--radius-full": `${radius.full}px`,
  "--shadow-sm": shadow.sm.light,
  "--shadow-md": shadow.md.light,
};

// The Triage mark: three stacked bars, from the registry favicon
// (operator-ecosystem-registry-package brand/favicons/triage.svg), scaled to
// small coordinates so the bundle check does not read them as phone numbers.
function TriageMark() {
  return (
    <svg className="wordmark-mark" viewBox="0 0 19.6 13.4" aria-hidden="true" focusable="false">
      <rect x="0.52" y="0.6" width="18.47" height="3.1" fill="currentColor" />
      <rect x="3" y="5.22" width="13.51" height="3.08" fill="currentColor" fillOpacity="0.6" />
      <rect x="5.47" y="9.84" width="8.57" height="3.06" fill="currentColor" fillOpacity="0.4" />
    </svg>
  );
}

function Header({ demo, label, resetDemo }) {
  return (
    <header className={demo ? "topbar topbar-demo" : "topbar topbar-home"}>
      <a className="wordmark" href={demo ? "/demo/" : "/"} aria-label="RxTriage home">
        <TriageMark />
        <span className="wordmark-name"><span className="wordmark-rx">Rx</span>Triage</span>
      </a>
      {demo && (
        <div className="topbar-actions">
          <span className="demo-label">{label}</span>
          <button className="button button-quiet reset-button" type="button" onClick={resetDemo}>
            Reset demo
          </button>
        </div>
      )}
    </header>
  );
}

function CoverageReasons({ result }) {
  const [expanded, setExpanded] = useState(false);
  // Lead with the constraint someone should verify before calling. The engine
  // still owns the order of the pool and every input to the calculation.
  const lead = result.reasons.find((reason) => reason.signalId === "quickTurnaround")
    ?? result.reasons.find((reason) => reason.delta < 0)
    ?? result.reasons.find((reason) => reason.signalId === "activeAvailability")
    ?? result.reasons[0];
  return (
    <div className="reason-block">
      <div className="reason-summary">
        <p className="lead-reason">{lead?.text ?? "Confirm availability for this shift."}</p>
        {lead && (
          <button
            className="text-button reason-toggle"
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? "Hide details" : "Check details"}
          </button>
        )}
      </div>
      {expanded && (
        <div className="reason-detail">
          <ul className="factor-list">
            {result.reasons.map((entry) => <li key={entry.signalId}>{entry.text}</li>)}
          </ul>
          <details className="order-calculation">
            <summary className="text-button">How the list is ordered</summary>
            <p className="guide-note">Points sort the suggested calls. You choose whom to contact.</p>
            <div className="reason-line reason-start">
              <span>Starting points</span>
              <strong>{result.startingScore}</strong>
            </div>
            {result.reasons.map((entry) => (
              <div className="reason-line" key={entry.signalId}>
                <span>{entry.text}</span>
                <strong>{entry.delta > 0 ? "+" : ""}{entry.delta}</strong>
              </div>
            ))}
            <div className="reason-line reason-total">
              <span>Total</span>
              <strong>{result.score}</strong>
            </div>
          </details>
        </div>
      )}
    </div>
  );
}

function CallActions({ candidate, disabled, covering, onOutcome }) {
  const [open, setOpen] = useState(false);
  const firstOutcomeRef = useRef(null);
  useEffect(() => {
    if (open) firstOutcomeRef.current?.focus();
  }, [open]);
  if (disabled) return covering ? <span className="covered-lock">Confirmed</span> : null;
  if (!open) {
    return (
      <button className="button button-quiet call-button" type="button" onClick={() => setOpen(true)}>
        Log call
      </button>
    );
  }
  return (
    <div className="call-options" aria-label={`Call outcome for ${candidate.name}`}>
      <button ref={firstOutcomeRef} className="button button-quiet" type="button" onClick={() => { onOutcome("no-answer"); setOpen(false); }}>No answer</button>
      <button className="button button-quiet" type="button" onClick={() => { onOutcome("declined"); setOpen(false); }}>Declined</button>
      <button className="button button-primary" type="button" onClick={() => { onOutcome("will-cover"); setOpen(false); }}>Will cover</button>
    </div>
  );
}

function CandidateRow({ candidate, result, disabled, calls, onOutcome }) {
  const covering = result.state === "covering";
  const lastCall = calls[calls.length - 1];
  const rowClass = ["candidate-row", covering ? "candidate-covering" : "", disabled && !covering ? "candidate-closed" : ""].filter(Boolean).join(" ");
  return (
    <article className={rowClass} data-member-id={candidate.id} aria-label={covering ? `${candidate.name}, covering` : undefined}>
      <div className="candidate-rank">
        <span className="rank-number" aria-hidden={covering}>{covering ? "✓" : result.rank}</span>
      </div>
      <div className="candidate-main">
        <div className="candidate-heading">
          <h3>{candidate.name}</h3>
          <span className="candidate-role">{candidate.role}</span>
          {covering && <span className="covering-cue">Covering</span>}
          {!covering && lastCall && <span className="call-cue">{lastCall.outcomeLabel} at {lastCall.time}</span>}
        </div>
        <p className="candidate-home">{candidate.homeStore.label}, {candidate.homeStore.city}</p>
        <CoverageReasons result={result} />
      </div>
      <div className="candidate-action">
        <CallActions candidate={candidate} disabled={disabled} covering={covering} onOutcome={(outcome) => onOutcome(candidate.id, outcome)} />
      </div>
    </article>
  );
}

function ExcludedPanel({ candidates, results }) {
  const [open, setOpen] = useState(false);
  const entries = results.filter((result) => result.state === "excluded");
  return (
    <section className="excluded-panel">
      <button className="disclosure-button" type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <span>Not available</span>
        <span className="disclosure-count">{entries.length}</span>
        <span className="disclosure-caret" aria-hidden="true">{open ? "−" : "+"}</span>
      </button>
      {open && (
        <div className="excluded-list">
          {entries.map((result) => {
            const candidate = candidates.find((entry) => entry.id === result.memberId);
            return (
              <div className="excluded-row" key={result.memberId}>
                <div>
                  <strong>{candidate.name}</strong>
                  <span>{candidate.role}</span>
                </div>
                <p>{result.reasons[0]?.text}</p>
              </div>
            );
          })}
          {entries.length === 0 && <p className="empty-inline">Everyone in the pool is available.</p>}
        </div>
      )}
    </section>
  );
}

function CallLog({ entries, candidates, callout }) {
  if (entries.length === 0) {
    return (
      <section className="panel call-log-panel call-log-empty" aria-labelledby="log-title">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Contact history</p>
            <h2 id="log-title">Call log</h2>
          </div>
          <span className="count-pill">0</span>
        </div>
        <p className="empty-copy">Log the first call when you are ready. Each attempt stays here.</p>
      </section>
    );
  }

  return (
    <section className="panel call-log-panel" aria-labelledby="log-title" aria-live="polite">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Contact history</p>
          <h2 id="log-title">Call log</h2>
        </div>
        <span className="count-pill">{entries.length}</span>
      </div>
      <ol className="log-list">
        {entries.map((entry) => {
          const candidate = candidates.find((person) => person.id === entry.memberId);
          return (
            <li key={entry.sequence}>
              <div className="log-marker" aria-hidden="true">{entry.outcome === "will-cover" ? "✓" : entry.outcome === "declined" ? "×" : "·"}</div>
              <div className="log-copy" id={`log-${entry.memberId}`} data-log-member={entry.memberId} tabIndex={-1}>
                <strong>{candidate.name}</strong>
                <span>{entry.outcomeLabel}</span>
              </div>
              <time>{entry.time}</time>
            </li>
          );
        })}
      </ol>
      {callout.status === "covered" && (
        <p className="covered-summary">
          Covered by {candidates.find((person) => person.id === callout.coveredBy)?.name} after {entries.length} {entries.length === 1 ? "call" : "calls"}.
        </p>
      )}
    </section>
  );
}

const guideRows = [
  ["activeAvailability", "Available for the full shift"],
  ["quickTurnaround", `Under ${rxSkin.minimumRestHours} hours between shifts`],
  ["recentCoverageBurden", `Extra shifts covered in the last ${rxSkin.coverageWindowDays} days`],
  ["weeklyHours", "Projected hours this week"],
  ["splitShift", "Another shift earlier today"],
  ["declinedToday", "An earlier decline today"],
  ["lightWeek", "Room in this week’s schedule"],
  ["storeFamiliarity", "Experience at this store"],
].filter(([id]) => rxSkin.signals[id].enabled);

function CoverageGuide({ previewCount = null, covered = false }) {
  const [showAllRows, setShowAllRows] = useState(previewCount === null);
  const rows = showAllRows ? guideRows : guideRows.slice(0, previewCount);
  return (
    <section className="panel coverage-guide" aria-labelledby="guide-title">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Coverage checks</p>
          <h2 id="guide-title">{covered ? "Scheduling factors" : "Before you call"}</h2>
        </div>
      </div>
      <ul className="guide-list">
        {rows.map(([id, label]) => <li key={id}>{label}</li>)}
      </ul>
      {!showAllRows && (
        <button className="text-button guide-more" type="button" onClick={() => setShowAllRows(true)}>
          Show all {guideRows.length} checks
        </button>
      )}
      {showAllRows && (rxSkin.signals.alreadyScheduled.enabled || rxSkin.signals.timeOff.enabled) && (
        <p className="guide-note">Overlapping shifts and time off remove a pharmacist from the call list.</p>
      )}
    </section>
  );
}

function DemoBoard({ demo, state, onReset, onOutcome, look, label, showcase }) {
  const resultRows = state ? scorePool({ callout: state.callout, pool: state.pool, callLog: state.callLog, clock: state.clock }) : [];
  const active = resultRows.filter((result) => result.state === "active");
  const covered = state?.callout.status === "covered";
  const covering = covered ? resultRows.find((result) => result.state === "covering") : null;
  const phone = useMediaQuery(PHONE_QUERY);
  const viewportHeight = useViewportHeight();
  const [showAll, setShowAll] = useState(false);
  const orderedRows = covering ? [covering, ...active] : active;
  // One focal point: the best few calls. The rest wait behind one control.
  const fits = Math.max(2, Math.min(6, Math.floor((viewportHeight - 470) / 98)));
  const limit = covered ? 1 : phone ? 2 : fits;
  const visibleRows = showAll ? orderedRows : orderedRows.slice(0, limit);
  const hiddenCount = orderedRows.length - visibleRows.length;

  return (
    <main className={`app-shell ${demo ? `look-${look}` : "look-ledger app-shell-home"}`} style={tokenStyle} data-look={look} data-showcase={showcase ? "true" : undefined}>
      <Header demo={demo} label={label} resetDemo={onReset} />
      {demo && state ? (
        <div className="workspace">
          <div className="workspace-heading">
            <div>
              <p className="eyebrow">Coverage response</p>
              <h1>{covered ? "Coverage confirmed" : "One callout. A clear next call."}</h1>
            </div>
            <div className="board-time">
              <span>{state.clock.dateLabel}</span>
              <span className="time-dot" aria-hidden="true" />
              <span>{state.callout.reportedAt} {state.clock.timezoneLabel}</span>
            </div>
          </div>

          <section className="callout-card" aria-labelledby="callout-title">
            <div className="callout-status"><span className={`status-dot ${covered ? "status-covered" : ""}`} />{covered ? "Covered" : "Open callout"}</div>
            <div className="callout-place">
              <p className="eyebrow">{state.callout.store.city}</p>
              <h2 id="callout-title">{state.callout.store.label}</h2>
              <p className="callout-subline">Pharmacist coverage · 06:00 to 14:00</p>
            </div>
            <div className="callout-reported">
              <span>Callout reported</span>
              <strong>{state.callout.reportedAt} {state.clock.timezoneLabel}</strong>
              <span>Staff RPh · no reason recorded</span>
            </div>
            <div className="callout-need">
              <span>Coverage needed</span>
              <strong>8 hours</strong>
            </div>
          </section>

          <div className="board-grid">
            <section className="shortlist" aria-labelledby="shortlist-title">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">{covered ? "Call list closed" : "Suggested call order"}</p>
                  <h2 id="shortlist-title">Who can cover</h2>
                </div>
                <span className="count-pill">{active.length} available{covering ? " · 1 covering" : ""}</span>
              </div>
              <div className="candidate-list">
                {visibleRows.map((result) => {
                  const candidate = state.pool.find((person) => person.id === result.memberId);
                  return <CandidateRow candidate={candidate} result={result} disabled={covered} calls={state.callLog.filter((entry) => entry.memberId === result.memberId)} onOutcome={onOutcome} key={result.memberId} />;
                })}
                {hiddenCount > 0 && (
                  <button className="disclosure-button more-button" type="button" onClick={() => setShowAll(true)}>
                    <span>{covered ? `Show the other ${hiddenCount}` : `Show ${hiddenCount} more ${hiddenCount === 1 ? "option" : "options"}`}</span>
                    <span className="disclosure-caret" aria-hidden="true">+</span>
                  </button>
                )}
                {visibleRows.length === 0 && !covered && <p className="empty-inline">No one is available for this callout.</p>}
              </div>
              <ExcludedPanel candidates={state.pool} results={resultRows} />
            </section>
            <aside className="right-rail">
              <CallLog entries={state.callLog} candidates={state.pool} callout={state.callout} />
              {!phone && <CoverageGuide covered={covered} key={covered ? "covered" : "open"} previewCount={covered && viewportHeight < 960 ? 4 : null} />}
            </aside>
          </div>
          <footer className="screen-footer"><span>Human chooses who to call</span><span>All demo activity stays in this tab</span></footer>
        </div>
      ) : (
        <div className="empty-state">
          <div className="empty-state-text">
            <p className="eyebrow">Coverage response</p>
            <h1>Ready when a shift opens.</h1>
            <p className="empty-state-copy">Start with the callout. Check availability, compare schedules and keep track of each call.</p>
            <a className="button button-primary empty-demo-link" href="/demo/">Open the fictional demo</a>
          </div>
          <CoverageGuide key={phone ? "phone" : "wide"} previewCount={phone ? 4 : null} />
        </div>
      )}
    </main>
  );
}

export default function TriageBoard({ mode, state, onReset, onOutcome, look = "ledger", label = null, showcase = false }) {
  return <DemoBoard demo={mode === "demo"} state={state} onReset={onReset} onOutcome={onOutcome} look={look} label={label} showcase={showcase} />;
}
