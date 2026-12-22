import React, { useMemo } from "react";
import {
  calculateDynamicTimeline,
  formatDynamicTimelineDate,
} from "../utils/dynamicTimeline";
import "./DynamicTimeline.css";

/*
|--------------------------------------------------------------------------
| Dynamic Sections - Independent Timeline Display
|--------------------------------------------------------------------------
| This component only renders timeline data. The parent editor/API must
| persist status and progressPercentage on the item's timeline object.
|
| Supported timeline shape:
| {
|   enabled: true,
|   startDate: "2026-01-01",
|   endDate: "2026-06-01",
|   isOngoing: false,
|   status: "completed", // not-started | in-progress | completed |
|                        // discontinued | present
|   progressPercentage: 100, // optional number 0..100
|   startLabel: "Started",
|   endLabel: "Completed",
|   description: "Optional text"
| }
|--------------------------------------------------------------------------
*/

const STATUS_META = {
  "not-started": { label: "Not Started", className: "not-started" },
  "in-progress": { label: "In Progress", className: "in-progress" },
  completed: { label: "Completed", className: "completed" },
  discontinued: { label: "Discontinued", className: "discontinued" },
  present: { label: "Present", className: "present" },
};

const DEFAULT_START_LABEL = "Started";
const DEFAULT_END_LABEL = "Completed";

const getText = (value) =>
  typeof value === "string" ? value.trim() : "";

const normalizeStatus = (value) => {
  const normalized = getText(value).toLowerCase().replace(/[\s_]+/g, "-");
  return Object.prototype.hasOwnProperty.call(STATUS_META, normalized)
    ? normalized
    : "";
};

const getTimelineStatus = (timeline, result) => {
  const explicitStatus = normalizeStatus(timeline.status);
  if (explicitStatus) return explicitStatus;

  if (timeline.isOngoing) return "in-progress";
  if (timeline.endDate) return "completed";

  if (result?.valid && result.startDate) {
    const start = new Date(result.startDate);
    const reference = new Date();
    if (!Number.isNaN(start.getTime()) && start > reference) {
      return "not-started";
    }
  }

  return "in-progress";
};

const getProgress = (value, status) => {
  if (status === "completed") return 100;
  if (value === "" || value === null || value === undefined) return null;

  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;

  return Math.min(100, Math.max(0, Math.round(numeric)));
};

const DynamicTimeline = ({
  timeline,
  className = "",
  compact = false,
  showDuration = true,
  showDescription = true,
  showProgress = true,
  referenceDate,
}) => {
  const timelineData = timeline || {};

  const result = useMemo(() => {
    if (!timelineData.enabled) return null;

    return calculateDynamicTimeline(
      timelineData.startDate,
      timelineData.endDate,
      Boolean(
        timelineData.isOngoing ||
        ["in-progress", "present"].includes(normalizeStatus(timelineData.status))
      ),
      referenceDate || new Date()
    );
  }, [
    timelineData.enabled,
    timelineData.startDate,
    timelineData.endDate,
    timelineData.isOngoing,
    timelineData.status,
    referenceDate,
  ]);

  const status = getTimelineStatus(timelineData, result);
  const statusMeta = STATUS_META[status];
  const progress = getProgress(timelineData.progressPercentage, status);
  const description = getText(timelineData.description);
  const startLabel = getText(timelineData.startLabel) || DEFAULT_START_LABEL;
  const endLabel = getText(timelineData.endLabel) || DEFAULT_END_LABEL;

  if (!timelineData.enabled) return null;

  if (!result || !result.valid) {
    return (
      <section
        className={[
          "dynamic-timeline",
          "dynamic-timeline--invalid",
          compact ? "dynamic-timeline--compact" : "",
          className,
        ].filter(Boolean).join(" ")}
        aria-label="Timeline"
      >
        <p className="dynamic-timeline__error" role="status">
          {result?.error || "Timeline information is currently unavailable."}
        </p>
      </section>
    );
  }

  const isPresent = status === "present";
  const isOngoing = Boolean(
    timelineData.isOngoing || isPresent || status === "in-progress"
  );
  const startDateLabel = formatDynamicTimelineDate(result.startDate);
  const endDateLabel = isOngoing
    ? "Present"
    : result.endDate
      ? formatDynamicTimelineDate(result.endDate)
      : "";

  const durationMilestones = Array.isArray(result.milestones)
    ? result.milestones.map((milestone, index) => ({
        id: milestone.id || `duration-${index}`,
        type: milestone.type || "duration",
        label: milestone.label || "",
        dateLabel:
          milestone.type === "current"
            ? "Present"
            : milestone.type === "year"
              ? `Year ${milestone.index}`
              : milestone.label || "",
        isCurrent: Boolean(milestone.isCurrent),
      }))
    : [];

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

  if (!isOngoing && endDateLabel) {
    milestones.push({
      id: "timeline-end",
      type: status === "discontinued" ? "discontinued" : "end",
      label: status === "discontinued" ? "Discontinued" : endLabel,
      dateLabel: endDateLabel,
      isCurrent: false,
    });
  } else if (isOngoing) {
    milestones.push({
      id: "timeline-present",
      type: "current",
      label: isPresent ? "Present" : "In Progress",
      dateLabel: "Present",
      isCurrent: true,
    });
  }

  return (
    <section
      className={[
        "dynamic-timeline",
        compact ? "dynamic-timeline--compact" : "",
        `dynamic-timeline--status-${statusMeta.className}`,
        className,
      ].filter(Boolean).join(" ")}
      aria-label="Dynamic item timeline"
    >
      <div className="dynamic-timeline__top">
        <div className="dynamic-timeline__heading">
          <span className="dynamic-timeline__eyebrow">Timeline</span>
          {showDuration && result.durationLabel ? (
            <span className="dynamic-timeline__duration">
              {result.durationLabel}
            </span>
          ) : null}
        </div>

        <span
          className={[
            "dynamic-timeline__status",
            `dynamic-timeline__status--${statusMeta.className}`,
          ].join(" ")}
          aria-label={`Status: ${statusMeta.label}`}
        >
          <span className="dynamic-timeline__status-dot" aria-hidden="true" />
          {statusMeta.label}
        </span>
      </div>

      {showDescription && description ? (
        <p className="dynamic-timeline__description">{description}</p>
      ) : null}

      {showProgress && progress !== null ? (
        <div className="dynamic-timeline__progress">
          <div className="dynamic-timeline__progress-heading">
            <span>Progress</span>
            <strong>{progress}%</strong>
          </div>
          <div
            className="dynamic-timeline__progress-track"
            role="progressbar"
            aria-label="Timeline progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <span
              className="dynamic-timeline__progress-fill"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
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
                ].filter(Boolean).join(" ")}
                key={milestone.id}
              >
                <span className="dynamic-timeline__connector" aria-hidden="true" />
                <span className="dynamic-timeline__dot" aria-hidden="true" />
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
