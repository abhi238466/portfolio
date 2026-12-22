const mongoose = require("mongoose");

/*
|--------------------------------------------------------------------------
| DYNAMIC SECTION FIELD OPTION SCHEMA
|--------------------------------------------------------------------------
*/
const dynamicSectionFieldOptionSchema = new mongoose.Schema(
  {
    label: {
      type: String,
      required: [true, "Option label is required."],
      trim: true,
      maxlength: [100, "Option label cannot exceed 100 characters."],
    },
    value: {
      type: String,
      required: [true, "Option value is required."],
      trim: true,
      maxlength: [100, "Option value cannot exceed 100 characters."],
    },
    displayOrder: {
      type: Number,
      default: 0,
      min: [0, "Option display order cannot be negative."],
    },
  },
  { _id: true }
);

/*
|--------------------------------------------------------------------------
| DYNAMIC SECTION FIELD DEFINITION SCHEMA
|--------------------------------------------------------------------------
| checkboxMode is used only when a checkbox field has configured options:
| - single: one option value
| - multiple: an array of option values
| A checkbox without options remains a normal Boolean field.
|--------------------------------------------------------------------------
*/
const dynamicSectionFieldSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: [true, "Field key is required."],
      trim: true,
      lowercase: true,
      match: [
        /^[a-z][a-z0-9_]*$/,
        "Field key must start with a letter and contain only lowercase letters, numbers, and underscores.",
      ],
      maxlength: [60, "Field key cannot exceed 60 characters."],
    },
    label: {
      type: String,
      required: [true, "Field label is required."],
      trim: true,
      maxlength: [100, "Field label cannot exceed 100 characters."],
    },
    type: {
      type: String,
      required: [true, "Field type is required."],
      enum: {
        values: [
          "text",
          "textarea",
          "url",
          "number",
          "date",
          "select",
          "checkbox",
          "single-link",
          "multiple-links",
          "single-image",
          "multiple-images",
        ],
        message: "Unsupported dynamic field type.",
      },
    },
    placeholder: {
      type: String,
      trim: true,
      default: "",
      maxlength: [200, "Placeholder cannot exceed 200 characters."],
    },
    helpText: {
      type: String,
      trim: true,
      default: "",
      maxlength: [500, "Help text cannot exceed 500 characters."],
    },
    defaultValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    isRequired: {
      type: Boolean,
      default: false,
    },
    minLength: {
      type: Number,
      default: null,
      min: [0, "Minimum length cannot be negative."],
      max: [10000, "Minimum length cannot exceed 10000."],
    },
    maxLength: {
      type: Number,
      default: null,
      min: [1, "Maximum length must be at least 1."],
      max: [10000, "Maximum length cannot exceed 10000."],
    },
    // Negative values are valid bounds for fields such as temperature.
    minValue: {
      type: Number,
      default: null,
    },
    maxValue: {
      type: Number,
      default: null,
    },
    options: {
      type: [dynamicSectionFieldOptionSchema],
      default: [],
    },
    checkboxMode: {
      type: String,
      enum: {
        values: ["single", "multiple"],
        message: "Checkbox mode must be single or multiple.",
      },
      default: undefined,
    },
    displayOrder: {
      type: Number,
      default: 0,
      min: [0, "Field display order cannot be negative."],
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
  { _id: true, minimize: false }
);

/*
|--------------------------------------------------------------------------
| DYNAMIC SECTION SCHEMA
|--------------------------------------------------------------------------
*/
const dynamicSectionSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Dynamic section title is required."],
      trim: true,
      maxlength: [120, "Dynamic section title cannot exceed 120 characters."],
    },
    slug: {
      type: String,
      required: [true, "Dynamic section slug is required."],
      trim: true,
      lowercase: true,
      maxlength: [150, "Dynamic section slug cannot exceed 150 characters."],
      match: [
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "Slug can contain lowercase letters, numbers, and single hyphens only.",
      ],
    },
    subtitle: {
      type: String,
      trim: true,
      default: "",
      maxlength: [250, "Subtitle cannot exceed 250 characters."],
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: [3000, "Section description cannot exceed 3000 characters."],
    },
    fields: {
      type: [dynamicSectionFieldSchema],
      default: [],
      validate: {
        validator(fields) {
          if (!Array.isArray(fields)) return false;

          const activeKeys = fields
            .filter((field) => field && field.isActive !== false)
            .map((field) => String(field.key || "").trim().toLowerCase());

          return activeKeys.length === new Set(activeKeys).size;
        },
        message: "Active dynamic section field keys must be unique.",
      },
    },
    isVisible: {
      type: Boolean,
      default: false,
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
    displayOrder: {
      type: Number,
      default: 0,
      min: [0, "Section display order cannot be negative."],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    minimize: false,
  }
);

/*
|--------------------------------------------------------------------------
| SLUG GENERATION
|--------------------------------------------------------------------------
| Keep explicit slugs unchanged. Generate only when the service/model caller
| has not supplied one. Collision handling belongs to the service layer.
|--------------------------------------------------------------------------
*/
dynamicSectionSchema.pre("validate", function generateSlug() {
  if (!this.slug && this.title) {
    this.slug = String(this.title)
      .trim()
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }
});

/*
|--------------------------------------------------------------------------
| INDEXES
|--------------------------------------------------------------------------
*/
dynamicSectionSchema.index({ slug: 1 }, { unique: true });
dynamicSectionSchema.index({ isActive: 1, isVisible: 1, displayOrder: 1 });
dynamicSectionSchema.index({ isActive: 1, isFeatured: 1, displayOrder: 1 });

/*
|--------------------------------------------------------------------------
| MODEL EXPORT
|--------------------------------------------------------------------------
*/
const DynamicSection =
  mongoose.models.DynamicSection ||
  mongoose.model("DynamicSection", dynamicSectionSchema);

module.exports = DynamicSection;