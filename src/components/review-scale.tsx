"use client";

import { useState } from "react";

const steps = [
  {
    id: "webhook",
    name: "Webhook",
    title: "GitHub sends the webhook",
    body: "A pull request was opened or updated.",
  },
  {
    id: "signature",
    name: "Signature",
    title: "Falcon checks the signature",
    body: "The delivery is verified, then the pull request is saved.",
  },
  {
    id: "diff",
    name: "Diff",
    title: "Inngest reads the diff",
    body: "The model returns issues, a risk score, and a suggestion.",
  },
  {
    id: "comment",
    name: "Comment",
    title: "Comments go back to GitHub",
    body: "The same lines show in Falcon and on the pull request.",
  },
] as const;

export function ReviewScale() {
  const [active, setActive] = useState(0);
  const step = steps[active];

  return (
    <div className="scale" style={{ "--step": active } as React.CSSProperties}>
      <div className="scale__track" role="tablist" aria-label="Review path">
        <span className="scale__baseline" aria-hidden="true" />
        <span className="scale__progress" aria-hidden="true" />
        {steps.map((item, index) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`scale-${item.id}`}
            className="scale__stop"
            aria-selected={active === index}
            aria-controls="scale-readout"
            tabIndex={active === index ? 0 : -1}
            onClick={() => setActive(index)}
            onMouseEnter={() => setActive(index)}
            onFocus={() => setActive(index)}
            onKeyDown={(event) => {
              if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
              event.preventDefault();
              const next =
                event.key === "ArrowRight"
                  ? (index + 1) % steps.length
                  : (index - 1 + steps.length) % steps.length;
              setActive(next);
              document.getElementById(`scale-${steps[next].id}`)?.focus();
            }}
          >
            <span className="scale__ticks" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
              <i className="is-major" />
            </span>
            <span className="scale__name">{item.name}</span>
          </button>
        ))}
      </div>
      <div
        className="scale__readout"
        id="scale-readout"
        role="tabpanel"
        aria-labelledby={`scale-${step.id}`}
      >
        <p className="scale__count">
          Step {active + 1} of {steps.length}
        </p>
        <h3>{step.title}</h3>
        <p>{step.body}</p>
      </div>
    </div>
  );
}
