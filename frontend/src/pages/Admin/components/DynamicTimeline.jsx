import React, { useMemo } from "react";
import {
  calculateDynamicTimeline,
  formatDynamicTimelineDate,
} from "../utils/dynamicTimeline";
import "./DynamicTimeline.css";

const STATUS_LABELS = {
  "not-started": "Not Started",
  "in-progress": "In Progress",
  completed: "Completed",
  discontinued: "Discontinued",
  present: "Present",
};

const getText = (value) =>
  typeof value === "string" ? value.trim() : "";

const joinClasses = (...values) => values.filter(Boolean).join(" ");

const inferStatus = (timeline) => {
  if (STATUS_LABELS[timeline.status]) return timeline.status;
  if (timeline.isOngoing) return "present";
  return timeline.endDate ? "completed" : "not-started";
};

const DynamicTimeline = ({
  timeline,
  className = "",
  compact = false,
  showDuration = true,
  showDescription = true,
  referenceDate,
}) => {
  const data = timeline && typeof timeline === "object" ? timeline : {};
  const enabled = data.enabled === true;
  const status = inferStatus(data);
  const isActive = ["in-progress", "present"].includes(status);
  const isTerminal = ["completed", "discontinued"].includes(status);

  const result = useMemo(() => {
    if (!enabled) return null;

    // A planned item has no elapsed duration yet; render its planned start point.
    if (status === "not-started") {
      const startDate = data.startDate
        ? formatDynamicTimelineDate(data.startDate)
        : "";
      return {
        valid: Boolean(startDate),
        error: startDate ? null : "A valid timeline start date is required.",
        isOngoing: false,
        durationLabel: "Not started",
        startDate,
        endDate: null,
        milestones: [],
      };
    }

    return calculateDynamicTimeline(
      data.startDate,
      isTerminal ? data.endDate : "",
      isActive,
      referenceDate || new Date()
    );
  }, [
    enabled,
    status,
    data.startDate,
    data.endDate,
    referenceDate,
  ]);

  if (!enabled) return null;

  const description = getText(data.description);
  const statusLabel = STATUS_LABELS[status] || "Not Started";
  const progressValue =
    data.progressPercentage === "" ||
    data.progressPercentage === null ||
    data.progressPercentage === undefined
      ? null
      : Number(data.progressPercentage);
  const hasProgress =
    Number.isFinite(progressValue) && progressValue >= 0 && progressValue <= 100;

  if (!result || !result.valid) {
    return (
      <section
        className={joinClasses(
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

  const startLabel =
    getText(data.startLabel) ||
    (status === "not-started" ? "Planned" : "Started");
  const endLabel =
    getText(data.endLabel) ||
    (status === "discontinued" ? "Discontinued" : "Completed");
  const startDateLabel =
    status === "not-started"
      ? result.startDate
      : formatDynamicTimelineDate(result.startDate);
  const endDateLabel =
    isActive
      ? "Present"
      : isTerminal
        ? formatDynamicTimelineDate(result.endDate)
        : "";

  const milestones = [
    {
      id: "timeline-start",
      type: "start",
      label: startLabel,
      dateLabel: startDateLabel,
      completed: status !== "not-started",
      isCurrent: false,
    },
    ...result.milestones.map((milestone, index) => ({
      ...milestone,
      id: milestone.id || `${milestone.type || "milestone"}-${index}`,
      dateLabel:
        milestone.type === "current"
          ? "Present"
          : milestone.type === "year" || milestone.type === "month"
            ? milestone.label
            : milestone.date
              ? formatDynamicTimelineDate(milestone.date)
              : "",
      completed: Boolean(milestone.completed),
      isCurrent: Boolean(milestone.isCurrent),
    })),
  ];

  if (isTerminal) {
    milestones.push({
      id: "timeline-end",
      type: status === "discontinued" ? "discontinued" : "end",
      label: endLabel,
      dateLabel: endDateLabel,
      completed: true,
      isCurrent: false,
    });
  } else if (isActive && milestones.length > 1) {
    const lastIndex = milestones.length - 1;
    milestones[lastIndex] = {
      ...milestones[lastIndex],
      label: status === "present" ? "Present" : "Current",
      dateLabel: "Present",
      isCurrent: true,
    };
  }

  return (
    <section
      className={joinClasses(
        "dynamic-timeline",
        compact && "dynamic-timeline--compact",
        `dynamic-timeline--status-${status}`,
        className
      )}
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
          className={joinClasses(
            "dynamic-timeline__status",
            `dynamic-timeline__status--${status}`
          )}
        >
          <span className="dynamic-timeline__status-dot" aria-hidden="true" />
          {statusLabel}
        </span>
      </div>

      {hasProgress ? (
        <div
          className="dynamic-timeline__progress"
          role="group"
          aria-label={`Progress ${progressValue}%`}
        >
          <div className="dynamic-timeline__progress-heading">
            <span>Progress</span>
            <strong>{progressValue}%</strong>
          </div>
          <div
            className="dynamic-timeline__progress-track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressValue}
            aria-label="Timeline progress"
          >
            <span
              className="dynamic-timeline__progress-fill"
              style={{ width: `${progressValue}%` }}
            />
          </div>
        </div>
      ) : null}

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
                className={joinClasses(
                  "dynamic-timeline__milestone",
                  `dynamic-timeline__milestone--${milestone.type}`,
                  milestone.completed && "dynamic-timeline__milestone--completed",
                  milestone.isCurrent && "dynamic-timeline__milestone--current",
                  isLast && "dynamic-timeline__milestone--last"
                )}
                key={milestone.id || `${milestone.type}-${index}`}
                aria-current={milestone.isCurrent ? "step" : undefined}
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
