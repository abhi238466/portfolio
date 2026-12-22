const mongoose = require("mongoose");

const { Schema } = mongoose;

/*
|--------------------------------------------------------------------------
| Dynamic Section Item Model
|--------------------------------------------------------------------------
|
| Stores one item/card belonging to a DynamicSection.
|
| - values: flexible values for configured text, number, date, select, etc.
| - links: one or multiple links associated with a configured field key.
| - media: Cloudinary image metadata associated with a configured field key.
| - timeline: optional timeline configuration and its independent timeline
|   calculation logic.
|
| IMPORTANT:
| This model is fully independent of the Experience model and its timeline
| helper. Do not import or call Experience timeline code from this file.
|
| Actual file buffers are never stored in MongoDB. Only Cloudinary metadata
| and secure delivery URLs are stored here.
|--------------------------------------------------------------------------
*/

/*
|--------------------------------------------------------------------------
| Independent Timeline Date Helpers
|--------------------------------------------------------------------------
|
| The timeline uses UTC calendar dates to avoid timezone-related date shifts.
| Month addition is clamped to the last valid day of the destination month.
|
| Examples:
| - Jan 31 + 1 month => Feb 28/29
| - Mar 31 - 1 month => Feb 28/29
|--------------------------------------------------------------------------
*/

const toValidDate = (value) => {
  if (!value) return null;

  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
};

const getDaysInUtcMonth = (year, monthIndex) =>
  new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

const addUtcMonthsClamped = (dateValue, monthsToAdd) => {
  const date = toValidDate(dateValue);

  if (!date || !Number.isInteger(monthsToAdd)) {
    return null;
  }

  const originalYear = date.getUTCFullYear();
  const originalMonth = date.getUTCMonth();
  const originalDay = date.getUTCDate();

  const absoluteMonth = originalYear * 12 + originalMonth + monthsToAdd;
  const targetYear = Math.floor(absoluteMonth / 12);
  const targetMonth = ((absoluteMonth % 12) + 12) % 12;
  const targetDay = Math.min(
    originalDay,
    getDaysInUtcMonth(targetYear, targetMonth)
  );

  return new Date(
    Date.UTC(
      targetYear,
      targetMonth,
      targetDay,
      date.getUTCHours(),
      date.getUTCMinutes(),
      date.getUTCSeconds(),
      date.getUTCMilliseconds()
    )
  );
};

/*
|--------------------------------------------------------------------------
| Completed Calendar Month Calculation
|--------------------------------------------------------------------------
|
| Counts completed calendar-month anniversaries rather than dividing days
| by 30. This keeps the result stable for months with different day counts.|--------------------------------------------------------------------------
*/

const getCompletedCalendarMonths = (startValue, endValue) => {
  const startDate = toValidDate(startValue);
  const endDate = toValidDate(endValue);

  if (!startDate || !endDate || endDate < startDate) {
    return null;
  }

  let completedMonths = 0;

  while (true) {
    const nextAnniversary = addUtcMonthsClamped(startDate, completedMonths + 1);

    if (!nextAnniversary || nextAnniversary > endDate) {
      break;
    }

    completedMonths += 1;

    // Defensive guard against unexpected invalid date behavior.
    if (completedMonths > 1200) {
      break;
    }
  }

  return completedMonths;
};

const formatMonthLabel = (monthCount) =>
  `${monthCount} ${monthCount === 1 ? "Month" : "Months"}`;

const formatYearLabel = (yearCount) =>
  `${yearCount} ${yearCount === 1 ? "Year" : "Years"}`;

/*
|--------------------------------------------------------------------------
| Independent Timeline Builder
|--------------------------------------------------------------------------
|
| Rules:
| 1. Less than 12 completed months:
|    Show month-wise milestones.
| 2. 12 months or more:
|    Show each completed full year first, then remaining months.
| 3. Ongoing:
|    Calculate progress up to the supplied reference date (today by default).
| 4. Exactly 12, 24, 36... months:
|    Show only full-year milestones; do not add a zero-month milestone.
|
| The returned milestones are the timeline points. The Admin/Public timeline
| component can connect these points with a horizontal line and dots.
|--------------------------------------------------------------------------
*/

const buildDynamicTimeline = (timelineValue, referenceDate = new Date()) => {
  const timeline = timelineValue || {};

  if (!timeline.enabled) {
    return {
      enabled: false,
      isOngoing: false,
      totalMonths: 0,
      completedYears: 0,
      remainingMonths: 0,
      milestones: [],
    };
  }

  const startDate = toValidDate(timeline.startDate);

  if (!startDate) {
    return {
      enabled: true,
      isValid: false,
      error: "A valid timeline start date is required.",
      isOngoing: Boolean(timeline.isOngoing),
      totalMonths: 0,
      completedYears: 0,
      remainingMonths: 0,
      milestones: [],
    };
  }

  const status = timeline.status ||
    (timeline.isOngoing ? "present" : timeline.endDate ? "completed" : "not-started");
  const isOngoing = ["in-progress", "present"].includes(status);

  if (status === "not-started") {
    return {
      enabled: true,
      isValid: true,
      status,
      isOngoing: false,
      startDate,
      endDate: null,
      totalMonths: 0,
      completedYears: 0,
      remainingMonths: 0,
      durationLabel: "Not started",
      milestones: [{
        index: 0,
        type: "start",
        label: timeline.startLabel || "Planned",
        monthOffset: 0,
        date: startDate,
        isCurrent: false,
      }],
    };
  }

  const endDate = isOngoing
    ? toValidDate(referenceDate) || new Date()
    : toValidDate(timeline.endDate);

  if (!endDate) {
    return {
      enabled: true,
      isValid: false,
      error: "A valid timeline end date is required.",
      status,
      isOngoing,
      totalMonths: 0,
      completedYears: 0,
      remainingMonths: 0,
      milestones: [],
    };
  }

  if (endDate < startDate) {
    return {
      enabled: true,
      isValid: false,
      error: "Timeline end date cannot be earlier than its start date.",
      status,
      isOngoing,
      totalMonths: 0,
      completedYears: 0,
      remainingMonths: 0,
      milestones: [],
    };
  }

  const totalMonths = getCompletedCalendarMonths(startDate, endDate);

  if (totalMonths === null) {
    return {
      enabled: true,
      isValid: false,
      error: "Timeline dates are invalid.",
      status,
      isOngoing,
      totalMonths: 0,
      completedYears: 0,
      remainingMonths: 0,
      milestones: [],
    };
  }

  const completedYears = Math.floor(totalMonths / 12);
  const remainingMonths = totalMonths % 12;
  const milestones = [];

  const addMilestone = (type, label, monthOffset, date) => {
    milestones.push({
      index: milestones.length,
      type,
      label,
      monthOffset,
      date,
      isCurrent: isOngoing && monthOffset === totalMonths,
    });
  };

  // The starting point is always present so the timeline has a clear origin.
  addMilestone(
    "start",
    timeline.startLabel || "Started",
    0,
    startDate
  );

  if (totalMonths < 12) {
    // Under one year: show every completed month.
    for (let month = 1; month <= totalMonths; month += 1) {
      const milestoneDate = addUtcMonthsClamped(startDate, month);

      addMilestone(
        "month",
        formatMonthLabel(month),
        month,
        milestoneDate
      );
    }
  } else {
    // One year or more: full years first.
    for (let year = 1; year <= completedYears; year += 1) {
      const monthOffset = year * 12;
      const milestoneDate = addUtcMonthsClamped(startDate, monthOffset);

      addMilestone(
        "year",
        formatYearLabel(year),
        monthOffset,
        milestoneDate
      );
    }

    // Then show only the remaining months after the full-year milestones.
    for (let month = 1; month <= remainingMonths; month += 1) {
      const monthOffset = completedYears * 12 + month;
      const milestoneDate = addUtcMonthsClamped(startDate, monthOffset);

      addMilestone(
        "month",
        formatMonthLabel(month),
        monthOffset,
        milestoneDate
      );
    }
  }

  // For ongoing timelines, make the current progress explicit when the
  // current date is between calendar-month anniversaries.
  if (isOngoing && totalMonths > 0) {
    const lastMilestone = milestones[milestones.length - 1];

    if (lastMilestone && lastMilestone.date < endDate) {
      milestones.push({
        index: milestones.length,
        type: "current",
        label: "Ongoing",
        monthOffset: totalMonths,
        date: endDate,
        isCurrent: true,
      });
    } else if (lastMilestone) {
      lastMilestone.isCurrent = true;
      lastMilestone.label =
        timeline.endLabel || `${lastMilestone.label} · Ongoing`;
    }
  } else if (!isOngoing && milestones.length > 0) {
    const lastMilestone = milestones[milestones.length - 1];
    lastMilestone.date = endDate;
    lastMilestone.label =
      timeline.endLabel || lastMilestone.label;
    lastMilestone.isCurrent = false;
  }

  return {
    enabled: true,
    isValid: true,
    status,
    isOngoing,
    progressPercentage:
      timeline.progressPercentage === null || timeline.progressPercentage === undefined
        ? null
        : Number(timeline.progressPercentage),
    startDate,
    endDate,
    totalMonths,
    completedYears,
    remainingMonths,
    durationLabel:
      completedYears > 0
        ? remainingMonths > 0
          ? `${formatYearLabel(completedYears)} ${formatMonthLabel(remainingMonths)}`
          : formatYearLabel(completedYears)
        : formatMonthLabel(totalMonths),
    milestones,
  };
};

/*
|--------------------------------------------------------------------------
| Flexible Field Value Schema
|--------------------------------------------------------------------------
*/

const dynamicItemValueSchema = new Schema(
  {
    fieldKey: {
      type: String,
      required: [true, "Field key is required."],
      trim: true,
      maxlength: [100, "Field key cannot exceed 100 characters."],
    },

    // The service layer validates the value against the section's field type.
    value: {
      type: Schema.Types.Mixed,
      default: null,
    },
  },
  {
    _id: false,
    minimize: false,
  }
);

/*
|--------------------------------------------------------------------------
| Dynamic Link Schema
|--------------------------------------------------------------------------
*/

const dynamicItemLinkSchema = new Schema(
  {
    fieldKey: {
      type: String,
      required: [true, "Link field key is required."],
      trim: true,
      maxlength: [100, "Link field key cannot exceed 100 characters."],
    },

    label: {
      type: String,
      trim: true,
      maxlength: [150, "Link label cannot exceed 150 characters."],
      default: "",
    },

    url: {
      type: String,
      required: [true, "Link URL is required."],
      trim: true,
      maxlength: [2048, "Link URL cannot exceed 2048 characters."],
    },

    type: {
      type: String,
      enum: {
        values: ["website", "document", "social", "email", "external", "other"],
        message: "Invalid link type.",
      },
      default: "external",
    },

    displayOrder: {
      type: Number,
      default: 0,
      min: [0, "Display order cannot be negative."],
    },

    isVisible: {
      type: Boolean,
      default: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

/*
|--------------------------------------------------------------------------
| Cloudinary Media Schema
|--------------------------------------------------------------------------
*/

const dynamicItemMediaSchema = new Schema(
  {
    fieldKey: {
      type: String,
      required: [true, "Image field key is required."],
      trim: true,
      maxlength: [100, "Image field key cannot exceed 100 characters."],
    },

    publicId: {
      type: String,
      required: [true, "Cloudinary public ID is required."],
      trim: true,
      maxlength: [500, "Cloudinary public ID cannot exceed 500 characters."],
    },

    secureUrl: {
      type: String,
      required: [true, "Secure image URL is required."],
      trim: true,
      maxlength: [2048, "Image URL cannot exceed 2048 characters."],
    },

    resourceType: {
      type: String,
      enum: {
        values: ["image"],
        message: "Only image resources are supported in this model.",
      },
      default: "image",
    },

    format: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: [20, "Image format cannot exceed 20 characters."],
      default: "",
    },

    originalName: {
      type: String,
      trim: true,
      maxlength: [255, "Original file name cannot exceed 255 characters."],
      default: "",
    },

    mimeType: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: [100, "MIME type cannot exceed 100 characters."],
      default: "",
    },

    size: {
      type: Number,
      min: [0, "File size cannot be negative."],
      default: 0,
    },

    width: {
      type: Number,
      min: [0, "Image width cannot be negative."],
      default: null,
    },

    height: {
      type: Number,
      min: [0, "Image height cannot be negative."],
      default: null,
    },

    altText: {
      type: String,
      trim: true,
      maxlength: [300, "Alt text cannot exceed 300 characters."],
      default: "",
    },

    caption: {
      type: String,
      trim: true,
      maxlength: [500, "Caption cannot exceed 500 characters."],
      default: "",
    },

    displayOrder: {
      type: Number,
      default: 0,
      min: [0, "Display order cannot be negative."],
    },

    isPrimary: {
      type: Boolean,
      default: false,
    },

    isVisible: {
      type: Boolean,
      default: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

/*
|--------------------------------------------------------------------------
| Optional Independent Timeline Schema
|--------------------------------------------------------------------------
*/

const dynamicItemTimelineSchema = new Schema(
  {
    enabled: {
      type: Boolean,
      default: false,
    },

    startDate: {
      type: Date,
      default: null,
    },

    endDate: {
      type: Date,
      default: null,
    },

    // Undefined preserves legacy records; validation derives a status when absent.
    status: {
      type: String,
      enum: {
        values: ["not-started", "in-progress", "completed", "discontinued", "present"],
        message: "Invalid timeline status.",
      },
      default: undefined,
    },

    progressPercentage: {
      type: Number,
      default: null,
      min: [0, "Timeline progress cannot be below 0."],
      max: [100, "Timeline progress cannot exceed 100."],
    },

    isOngoing: {
      type: Boolean,
      default: false,
    },

    startLabel: {
      type: String,
      trim: true,
      maxlength: [100, "Timeline start label cannot exceed 100 characters."],
      default: "",
    },

    endLabel: {
      type: String,
      trim: true,
      maxlength: [100, "Timeline end label cannot exceed 100 characters."],
      default: "",
    },

    description: {
      type: String,
      trim: true,
      maxlength: [1000, "Timeline description cannot exceed 1000 characters."],
      default: "",
    },
  },
  {
    _id: false,
    minimize: false,
  }
);

/*
|--------------------------------------------------------------------------
| Main Dynamic Section Item Schema
|--------------------------------------------------------------------------
*/

const dynamicSectionItemSchema = new Schema(
  {
    section: {
      type: Schema.Types.ObjectId,
      ref: "DynamicSection",
      required: [true, "Parent dynamic section is required."],
      index: true,
    },

    values: {
      type: [dynamicItemValueSchema],
      default: [],
    },

    links: {
      type: [dynamicItemLinkSchema],
      default: [],
    },

    media: {
      type: [dynamicItemMediaSchema],
      default: [],
    },

    timeline: {
      type: dynamicItemTimelineSchema,
      default: () => ({}),
    },

    isVisible: {
      type: Boolean,
      default: true,
    },

    isFeatured: {
      type: Boolean,
      default: false,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    displayOrder: {
      type: Number,
      default: 0,
      min: [0, "Display order cannot be negative."],
    },
  },
  {
    timestamps: true,
    minimize: false,
    optimisticConcurrency: true,
  }
);

/*
|--------------------------------------------------------------------------
| Timeline Validation
|--------------------------------------------------------------------------
*/

dynamicSectionItemSchema.pre("validate", function validateDynamicItem() {
  const timeline = this.timeline;

  // Timeline is optional. Skip timeline-specific validation when it is disabled.
  // This is synchronous Mongoose document middleware; no callback is required.
  if (!timeline || !timeline.enabled) return;

  // Infer status for documents created before the explicit status field existed.
  if (!timeline.status) {
    timeline.status = timeline.isOngoing
      ? "present"
      : timeline.endDate
        ? "completed"
        : "not-started";
  }

  const activeStatuses = ["in-progress", "present"];
  const terminalStatuses = ["completed", "discontinued"];
  const isActive = activeStatuses.includes(timeline.status);
  const isTerminal = terminalStatuses.includes(timeline.status);

  if (!timeline.startDate || Number.isNaN(new Date(timeline.startDate).getTime())) {
    this.invalidate("timeline.startDate", "A valid start date is required when the timeline is enabled.");
    return;
  }

  // Keep the legacy flag synchronized for existing controller/component code.
  timeline.isOngoing = isActive;

  if (timeline.status === "not-started") {
    if (timeline.endDate) {
      this.invalidate("timeline.endDate", "A not-started timeline cannot have an end date.");
    }
    if (timeline.progressPercentage !== null && timeline.progressPercentage !== 0) {
      this.invalidate("timeline.progressPercentage", "A not-started timeline must have 0% progress.");
    }
    return;
  }

  if (isActive && timeline.endDate) {
    this.invalidate("timeline.endDate", "An in-progress or present timeline cannot have an end date.");
    return;
  }

  if (isTerminal && !timeline.endDate) {
    this.invalidate("timeline.endDate", "An end date is required for completed or discontinued timelines.");
    return;
  }

  if (
    timeline.endDate &&
    new Date(timeline.endDate).getTime() < new Date(timeline.startDate).getTime()
  ) {
    this.invalidate("timeline.endDate", "Timeline end date cannot be earlier than its start date.");
  }

  if (timeline.status === "completed") {
    timeline.progressPercentage = 100;
  }
});

/*
|--------------------------------------------------------------------------
| Instance Method: Build This Item's Timeline
|--------------------------------------------------------------------------
|
| Usage:
| const timelineData = item.buildTimeline();
| const previewData = item.buildTimeline(new Date("2026-12-22"));
|--------------------------------------------------------------------------
*/

dynamicSectionItemSchema.methods.buildTimeline = function buildTimeline(
  referenceDate = new Date()
) {
  return buildDynamicTimeline(this.timeline, referenceDate);
};

/*
|--------------------------------------------------------------------------
| Static Method: Build Timeline From Plain Timeline Data
|--------------------------------------------------------------------------
|
| Useful when a controller/service needs to preview timeline data before
| saving a DynamicSectionItem document.
|--------------------------------------------------------------------------
*/

dynamicSectionItemSchema.statics.buildTimeline = function buildTimeline(
  timelineValue,
  referenceDate = new Date()
) {
  return buildDynamicTimeline(timelineValue, referenceDate);
};

/*
|--------------------------------------------------------------------------
| Indexes
|--------------------------------------------------------------------------
*/

dynamicSectionItemSchema.index({
  section: 1,
  isActive: 1,
  isVisible: 1,
  displayOrder: 1,
});

dynamicSectionItemSchema.index({
  section: 1,
  isFeatured: -1,
  displayOrder: 1,
});

dynamicSectionItemSchema.index({
  section: 1,
  updatedAt: -1,
});

/*
|--------------------------------------------------------------------------
| Model Export
|--------------------------------------------------------------------------
*/

const DynamicSectionItem =
  mongoose.models.DynamicSectionItem ||
  mongoose.model(
    "DynamicSectionItem",
    dynamicSectionItemSchema
  );

module.exports = DynamicSectionItem