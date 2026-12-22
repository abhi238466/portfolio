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
| This component is intentionally independent from the Experience timeline.
| It consumes only the Dynamic Sections utility:
|   ../utils/dynamicTimeline.js
|
| Expected timeline shape:
| {
|   enabled: true,
|   startDate: "2026-01-01",
|   endDate: "2026-06-01", // omit when ongoing
|   isOngoing: false,
|   startLabel: "Started", // optional
|   endLabel: "Completed", // optional
|   description: "Optional description"
| }
|
| The utility calculates dates and duration. This component only renders
| the connected line, milestone dots, labels and accessible scroll region.
|--------------------------------------------------------------------------
*/

const DEFAULT_START_LABEL = "Started";
const DEFAULT_END_LABEL = "Completed";

const getText = (value) =>
  typeof value === "string" ? value.trim() : "";

const getTimelineClassName = (...names) =>
  names.filter(Boolean).join(" ");

const DynamicTimeline = ({
  timeline,
  className = "",
  compact = false,
  showDuration = true,
  showDescription = true,
  referenceDate,
}) => {
  const timelineData =
    timeline && typeof timeline === "object" ? timeline : {};

  const isEnabled = timelineData.enabled === true;
  const isOngoing = Boolean(timelineData.isOngoing);

  const result = useMemo(() => {
    if (!isEnabled) {
      return null;
    }

    return calculateDynamicTimeline(
      timelineData.startDate,
      timelineData.endDate,
      isOngoing,
      referenceDate || new Date()
    );
  }, [
    isEnabled,
    timelineData.startDate,
    timelineData.endDate,
    isOngoing,
    referenceDate,
  ]);

  if (!isEnabled) {
    return null;
  }

  const description = getText(timelineData.description);
  const startLabel =
    getText(timelineData.startLabel) || DEFAULT_START_LABEL;
  const endLabel =
    getText(timelineData.endLabel) ||
    (isOngoing ? "Present" : DEFAULT_END_LABEL);

  if (!result || !result.valid) {
    return (
      <section
        className={getTimelineClassName(
          "dynamic-timeline",
          compact && "dynamic-timeline--compact",
          "dynamic-timeline--invalid",
          className
        )}
        aria-label="Dynamic item timeline"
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

  /*
   * The utility returns duration milestones only.
   * This component adds the start and end points for visual presentation.
   */
  const milestones = [
    {
      id: "timeline-start",
      type: "start",
      label: startLabel,
      dateLabel: startDateLabel,
      completed: true,
      isCurrent: false,
    },
    ...result.milestones.map((milestone) => ({
      ...milestone,
      dateLabel:
        milestone.type === "current"
          ? "Present"
          : milestone.type === "year"
            ? `Year ${milestone.index}`
            : milestone.type === "month"
              ? milestone.label
              : "",
      completed: Boolean(milestone.completed),
      isCurrent: Boolean(milestone.isCurrent),
    })),
  ];

  /*
   * For a completed timeline, append a distinct end point.
   * For an ongoing timeline, the utility's Current milestone is the endpoint.
   */
  if (!result.isOngoing) {
    milestones.push({
      id: "timeline-end",
      type: "end",
      label: endLabel,
      dateLabel: endDateLabel,
      completed: true,
      isCurrent: false,
    });
  } else if (milestones.length > 1) {
    const currentIndex = milestones.length - 1;
    milestones[currentIndex] = {
      ...milestones[currentIndex],
      label: "Current",
      dateLabel: endDateLabel,
      isCurrent: true,
    };
  }

  return (
    <section
      className={getTimelineClassName(
        "dynamic-timeline",
        compact && "dynamic-timeline--compact",
        result.isOngoing && "dynamic-timeline--ongoing",
        className
      )}
      aria-label="Dynamic item timeline"
    >
      <div className="dynamic-timeline__header">
        <div className="dynamic-timeline__heading">
          <span className="dynamic-timeline__eyebrow">Timeline</span>

          {showDuration && result.durationLabel ? (
            <span className="dynamic-timeline__duration">
              {result.durationLabel}
            </span>
          ) : null}
        </div>

        <span
          className={getTimelineClassName(
            "dynamic-timeline__status",
            result.isOngoing
              ? "dynamic-timeline__status--ongoing"
              : "dynamic-timeline__status--completed"
          )}
        >
          {result.isOngoing ? "Ongoing" : "Completed"}
        </span>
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
                className={getTimelineClassName(
                  "dynamic-timeline__milestone",
                  milestone.completed &&
                    "dynamic-timeline__milestone--completed",
                  milestone.isCurrent &&
                    "dynamic-timeline__milestone--current",
                  milestone.type === "start" &&
                    "dynamic-timeline__milestone--start",
                  milestone.type === "end" &&
                    "dynamic-timeline__milestone--end"
                )}
                key={milestone.id || `${milestone.type}-${index}`}
                aria-current={milestone.isCurrent ? "step" : undefined}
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
