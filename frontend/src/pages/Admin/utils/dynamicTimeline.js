/*
|--------------------------------------------------------------------------
| Dynamic Sections - Independent Timeline Utilities
|--------------------------------------------------------------------------
|
| This file contains pure date and milestone calculations for Dynamic
| Section items. It does not import or depend on the Experience timeline.
|
| Supported timeline behavior:
| - Under 12 completed months: Month 1, Month 2, ...
| - 12 months or more: Year 1, Year 2, ... followed by remaining months.
| - Ongoing items: completed milestones plus a final "Current" milestone.
| - Date-only strings (YYYY-MM-DD) are parsed in local calendar time to
|   avoid UTC timezone shifts.
|
| Public rendering should consume the returned data; it should not
| independently recalculate dates or durations.
|--------------------------------------------------------------------------
*/

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * Converts a supported date value into a valid local Date object.
 *
 * Date-only strings are parsed as local calendar dates rather than using
 * new Date("YYYY-MM-DD"), which can shift the visible day in some timezones.
 *
 * @param {string|Date|number|null|undefined} value
 * @returns {Date|null}
 */
export function parseDynamicTimelineDate(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      return null;
    }

    return new Date(
      value.getFullYear(),
      value.getMonth(),
      value.getDate()
    );
  }

  if (typeof value === "number") {
    const parsed = new Date(value);

    if (Number.isNaN(parsed.getTime())) {
      return null;
    }

    return new Date(
      parsed.getFullYear(),
      parsed.getMonth(),
      parsed.getDate()
    );
  }

  if (typeof value !== "string") {
    return null;
  }

  const trimmedValue = value.trim();

  if (!trimmedValue) {
    return null;
  }

  const dateOnlyMatch = trimmedValue.match(DATE_ONLY_PATTERN);

  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);

    const parsed = new Date(year, month - 1, day);

    // Reject impossible dates such as 2026-02-31 instead of allowing
    // JavaScript to roll them into the following month.
    if (
      parsed.getFullYear() !== year ||
      parsed.getMonth() !== month - 1 ||
      parsed.getDate() !== day
    ) {
      return null;
    }

    return parsed;
  }

  // For ISO timestamps and other explicit date-time strings, preserve the
  // calendar date represented in the local environment after parsing.
  const parsed = new Date(trimmedValue);

  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return new Date(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate()
  );
}

/**
 * Returns the number of calendar days between two local dates.
 * The start and end dates are both treated as calendar dates.
 *
 * @param {Date} startDate
 * @param {Date} endDate
 * @returns {number}
 */
function getCalendarDayDifference(startDate, endDate) {
  const startUtc = Date.UTC(
    startDate.getFullYear(),
    startDate.getMonth(),
    startDate.getDate()
  );

  const endUtc = Date.UTC(
    endDate.getFullYear(),
    endDate.getMonth(),
    endDate.getDate()
  );

  return Math.floor((endUtc - startUtc) / 86400000);
}

/**
 * Calculates completed calendar months between two dates.
 *
 * Example:
 * 10 Jan -> 10 Feb = 1 completed month
 * 10 Jan -> 09 Feb = 0 completed months
 * 31 Jan -> 28 Feb = 0 completed months
 *
 * This deliberately uses calendar anniversaries rather than assuming
 * every month has 30 days.
 *
 * @param {Date} startDate
 * @param {Date} endDate
 * @returns {number}
 */
function getCompletedCalendarMonths(startDate, endDate) {
  let months =
    (endDate.getFullYear() - startDate.getFullYear()) * 12 +
    (endDate.getMonth() - startDate.getMonth());

  if (endDate.getDate() < startDate.getDate()) {
    months -= 1;
  }

  return Math.max(0, months);
}

/**
 * Formats a completed month count as a readable duration.
 *
 * @param {number} totalMonths
 * @param {number} durationDays
 * @returns {string}
 */
export function formatDynamicTimelineDuration(
  totalMonths,
  durationDays = 0
) {
  if (
    !Number.isFinite(totalMonths) ||
    totalMonths < 0 ||
    !Number.isFinite(durationDays) ||
    durationDays < 0
  ) {
    return "";
  }

  if (totalMonths === 0) {
    return durationDays > 0 ? "Less than 1 month" : "0 months";
  }

  const years = Math.floor(totalMonths / 12);
  const remainingMonths = totalMonths % 12;

  if (years === 0) {
    return `${totalMonths} ${totalMonths === 1 ? "month" : "months"}`;
  }

  if (remainingMonths === 0) {
    return `${years} ${years === 1 ? "year" : "years"}`;
  }

  const yearLabel = `${years} ${years === 1 ? "year" : "years"}`;
  const monthLabel = `${remainingMonths} ${
    remainingMonths === 1 ? "month" : "months"
  }`;

  return `${yearLabel} ${monthLabel}`;
}

/**
 * Creates one normalized milestone object.
 *
 * @param {object} values
 * @returns {object}
 */
function createMilestone(values) {
  return {
    id: values.id,
    type: values.type,
    index: values.index,
    label: values.label,
    title: values.title,
    completed: Boolean(values.completed),
    isCurrent: Boolean(values.isCurrent),
  };
}

/**
 * Builds the timeline milestone sequence from a completed month count.
 *
 * Non-ongoing:
 * - 1 to 11 months: Month 1 ... Month N
 * - 12+ months: Year 1 ... Year N, then remaining months
 *
 * Ongoing:
 * - Completed years/months are shown first.
 * - A final Current milestone is appended to clearly identify the active
 *   timeline endpoint, including when the current date is an anniversary.
 *
 * @param {number} totalMonths
 * @param {boolean} isOngoing
 * @returns {Array<object>}
 */
function createMilestones(totalMonths, isOngoing) {
  const milestones = [];
  const years = Math.floor(totalMonths / 12);
  const remainingMonths = totalMonths % 12;

  if (years === 0) {
    for (let month = 1; month <= totalMonths; month += 1) {
      milestones.push(
        createMilestone({
          id: `month-${month}`,
          type: "month",
          index: month,
          label: `Month ${month}`,
          title: `Month ${month}`,
          completed: true,
          isCurrent: false,
        })
      );
    }
  } else {
    for (let year = 1; year <= years; year += 1) {
      milestones.push(
        createMilestone({
          id: `year-${year}`,
          type: "year",
          index: year,
          label: `Year ${year}`,
          title: `Year ${year}`,
          completed: true,
          isCurrent: false,
        })
      );
    }

    if (remainingMonths > 0) {
      const remainingLabel = `${remainingMonths} ${
        remainingMonths === 1 ? "month" : "months"
      }`;

      milestones.push(
        createMilestone({
          id: "remaining-months",
          type: "month",
          index: years + 1,
          label: remainingLabel,
          title: remainingLabel,
          completed: true,
          isCurrent: false,
        })
      );
    }
  }

  if (isOngoing) {
    milestones.push(
      createMilestone({
        id: "current",
        type: "current",
        index: milestones.length + 1,
        label: "Current",
        title: "Currently ongoing",
        completed: false,
        isCurrent: true,
      })
    );
  }

  if (milestones.length === 0 && !isOngoing) {
    milestones.push(
      createMilestone({
        id: "less-than-one-month",
        type: "month",
        index: 1,
        label: "Less than 1 month",
        title: "Less than 1 month",
        completed: true,
        isCurrent: false,
      })
    );
  }

  return milestones;
}

/**
 * Builds a complete, normalized timeline result for a Dynamic Section item.
 *
 * @param {string|Date|number} startDateValue
 * @param {string|Date|number|null} endDateValue
 * @param {boolean} isOngoing
 * @param {Date|string|number} nowValue
 * @returns {object}
 */
export function calculateDynamicTimeline(
  startDateValue,
  endDateValue,
  isOngoing = false,
  nowValue = new Date()
) {
  const startDate = parseDynamicTimelineDate(startDateValue);

  if (!startDate) {
    return {
      valid: false,
      error: "A valid start date is required.",
      startDate: null,
      endDate: null,
      isOngoing: Boolean(isOngoing),
      totalMonths: 0,
      years: 0,
      remainingMonths: 0,
      durationDays: 0,
      durationLabel: "",
      milestones: [],
    };
  }

  const normalizedOngoing = Boolean(isOngoing);
  const parsedNow = parseDynamicTimelineDate(nowValue);

  if (normalizedOngoing && !parsedNow) {
    return {
      valid: false,
      error: "The current date supplied for an ongoing timeline is invalid.",
      startDate,
      endDate: null,
      isOngoing: true,
      totalMonths: 0,
      years: 0,
      remainingMonths: 0,
      durationDays: 0,
      durationLabel: "",
      milestones: [],
    };
  }

  const endDate = normalizedOngoing
    ? parsedNow
    : parseDynamicTimelineDate(endDateValue);

  if (!endDate) {
    return {
      valid: false,
      error: "A valid end date is required for a completed timeline.",
      startDate,
      endDate: null,
      isOngoing: false,
      totalMonths: 0,
      years: 0,
      remainingMonths: 0,
      durationDays: 0,
      durationLabel: "",
      milestones: [],
    };
  }

  const durationDays = getCalendarDayDifference(startDate, endDate);

  if (durationDays < 0) {
    return {
      valid: false,
      error: "The end date cannot be earlier than the start date.",
      startDate,
      endDate,
      isOngoing: normalizedOngoing,
      totalMonths: 0,
      years: 0,
      remainingMonths: 0,
      durationDays,
      durationLabel: "",
      milestones: [],
    };
  }

  const totalMonths = getCompletedCalendarMonths(startDate, endDate);
  const years = Math.floor(totalMonths / 12);
  const remainingMonths = totalMonths % 12;

  return {
    valid: true,
    error: null,
    startDate,
    endDate,
    isOngoing: normalizedOngoing,
    totalMonths,
    years,
    remainingMonths,
    durationDays,
    durationLabel: formatDynamicTimelineDuration(
      totalMonths,
      durationDays
    ),
    milestones: createMilestones(totalMonths, normalizedOngoing),
  };
}

/**
 * Convenience export for components that only need the milestone array.
 *
 * @param {string|Date|number} startDate
 * @param {string|Date|number|null} endDate
 * @param {boolean} isOngoing
 * @param {Date|string|number} now
 * @returns {Array<object>}
 */
export function buildDynamicTimelineMilestones(
  startDate,
  endDate,
  isOngoing = false,
  now = new Date()
) {
  const result = calculateDynamicTimeline(
    startDate,
    endDate,
    isOngoing,
    now
  );

  return result.valid ? result.milestones : [];
}

/**
 * Formats a date for timeline labels without applying UTC conversion.
 *
 * @param {string|Date|number} value
 * @param {object} options
 * @returns {string}
 */
export function formatDynamicTimelineDate(
  value,
  options = {}
) {
  const date = parseDynamicTimelineDate(value);

  if (!date) {
    return "";
  }

  const {
    includeDay = false,
    includeMonth = true,
    includeYear = true,
  } = options;

  const parts = [];

  if (includeDay) {
    parts.push(String(date.getDate()));
  }

  if (includeMonth) {
    parts.push(MONTH_NAMES[date.getMonth()]);
  }

  if (includeYear) {
    parts.push(String(date.getFullYear()));
  }

  return parts.join(" ");
}

/**
 * Returns a stable display range for a timeline.
 *
 * @param {object} timelineResult
 * @returns {string}
 */
export function getDynamicTimelineDateRange(timelineResult) {
  if (!timelineResult || !timelineResult.valid) {
    return "";
  }

  const startLabel = formatDynamicTimelineDate(
    timelineResult.startDate
  );

  const endLabel = timelineResult.isOngoing
    ? "Present"
    : formatDynamicTimelineDate(timelineResult.endDate);

  if (!startLabel || !endLabel) {
    return "";
  }

  return `${startLabel} - ${endLabel}`;
}