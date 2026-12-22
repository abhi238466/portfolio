import React, { useMemo } from "react";
import {
  calculateDynamicTimeline,
  formatDynamicTimelineDate,
} from "../utils/dynamicTimeline";
import "./DynamicTimeline.css";

/*
|--------------------------------------------------------------------------
| Dynamic Sections - Independent Timeline Component
|--------------------------------------------------------------------------
|
| This component is independent of the Experience timeline.
| It receives the timeline object stored on a DynamicSectionItem.
|
| Expected timeline shape:
| {
|   enabled: true,
|   startDate: "2026-01-01",
|   endDate: "2026-06-01",
|   isOngoing: false,
|   startLabel: "Started",       // optional
|   endLabel: "Completed",      // optional
|   description: "Optional text" // optional
| }
|--------------------------------------------------------------------------
*/

const DEFAULT_START_LABEL = "Started";
const DEFAULT_END_LABEL = "Completed";

const getText = (value) =>
  typeof value === "string" ? value.trim() : "";

const DynamicTimeline = ({
  timeline,
  className = "",
  compact = false,
  showDuration = true,
  showDescription = true,
  referenceDate,
}) => {
  const timelineData = timeline || {};

  const result = useMemo(() => {
    if (!timelineData.enabled) {
      return null;
    }

    return calculateDynamicTimeline(
      timelineData.startDate,
      timelineData.endDate,
      Boolean(timelineData.isOngoing),
      referenceDate || new Date()
    );
  }, [
    timelineData.enabled,
    timelineData.startDate,
    timelineData.endDate,
    timelineData.isOngoing,
    referenceDate,
  ]);

  if (!timelineData.enabled) {
    return null;
  }

  const description = getText(timelineData.description);
  const startLabel =
    getText(timelineData.startLabel) || DEFAULT_START_LABEL;
  const endLabel =
    getText(timelineData.endLabel) || DEFAULT_END_LABEL;

  if (!result || !result.valid) {
    return (
      <section
        className={[
          "dynamic-timeline",
          "dynamic-timeline--invalid",
          compact ? "dynamic-timeline--compact" : "",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        aria-label="Timeline"
      >
        <p className="dynamic-timeline__error" role="status">
          {result?.error || "Timeline information is currently unavailable."}
        </p>
      </section>
    );
  }

  const startDateLabel = formatDynamicTimelineDate(result.startDate);
  const endDateLabel = result.isOngoing
    ? "Present"
    : formatDynamicTimelineDate(result.endDate);

  const durationMilestones = result.milestones.map((milestone) => ({
    id: milestone.id,
    type: milestone.type,
    label: milestone.label,
    dateLabel:
      milestone.type === "current"
        ? "Present"
        : milestone.type === "year"
          ? `Year ${milestone.index}`
          : milestone.label,
    isCurrent: Boolean(milestone.isCurrent),
  }));

  const milestones = [
    {
      id: "timeline-start",
      type: "start",
      label: startLabel,
      dateLabel: startDateLabel,
      isCurrent: false,
    },
    ...durationMilestones,
  ];

  // A completed timeline gets its own endpoint. Do not replace the final
  // duration milestone: e.g. Year 1 -> Year 2 -> 3 months -> Completed.
  if (!result.isOngoing) {
    milestones.push({
      id: "timeline-end",
      type: "end",
      label: endLabel,
      dateLabel: endDateLabel,
      isCurrent: false,
    });
  }

  return (
    <section
      className={[
        "dynamic-timeline",
        compact ? "dynamic-timeline--compact" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      aria-label="Dynamic item timeline"
    >
      <div className="dynamic-timeline__header">
        <div className="dynamic-timeline__heading">
          <span className="dynamic-timeline__eyebrow">Timeline</span>

          {showDuration && result.durationLabel ? (
            <span className="dynamic-timeline__duration">
              {result.isOngoing
                ? `${result.durationLabel} · Ongoing`
                : result.durationLabel}
            </span>
          ) : null}
        </div>
      </div>

      {showDescription && description ? (
        <p className="dynamic-timeline__description">{description}</p>
      ) : null}

      <div
        className="dynamic-timeline__scroll"
        role="region"
        aria-label="Timeline milestones"
        tabIndex={0}
      >
        <ol className="dynamic-timeline__track">
          {milestones.map((milestone, index) => {
            const isLast = index === milestones.length - 1;

            return (
              <li
                className={[
                  "dynamic-timeline__milestone",
                  `dynamic-timeline__milestone--${milestone.type}`,
                  milestone.isCurrent
                    ? "dynamic-timeline__milestone--current"
                    : "",
                  isLast ? "dynamic-timeline__milestone--last" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                key={milestone.id}
              >
                <span
                  className="dynamic-timeline__connector"
                  aria-hidden="true"
                />

                <span
                  className="dynamic-timeline__dot"
                  aria-hidden="true"
                />

                <span className="dynamic-timeline__milestone-content">
                  <span className="dynamic-timeline__milestone-label">
                    {milestone.label}
                  </span>

                  {milestone.dateLabel ? (
                    <span className="dynamic-timeline__milestone-date">
                      {milestone.dateLabel}
                    </span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
};

export default DynamicTimeline;