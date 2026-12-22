const mongoose = require("mongoose");

/*
|--------------------------------------------------------------------------
| DYNAMIC SECTION FIELD DEFINITION SCHEMA
|--------------------------------------------------------------------------
|
| Admin can create custom fields for every Dynamic Section.
|
| Supported field types:
| - text
| - textarea
| - url
| - number
| - date
| - select
| - checkbox
| - single-link
| - multiple-links
| - single-image
| - multiple-images
|
| Timeline is intentionally NOT a custom field. It is a common item-level
| feature and will be stored in DynamicSectionItem.
|
*/

const dynamicSectionFieldOptionSchema =
  new mongoose.Schema(
    {
      label: {
        type: String,
        required: true,
        trim: true,
        maxlength: 100,
      },

      value: {
        type: String,
        required: true,
        trim: true,
        maxlength: 100,
      },

      displayOrder: {
        type: Number,
        default: 0,
        min: 0,
      },
    },
    {
      _id: true,
    }
  );

const dynamicSectionFieldSchema =
  new mongoose.Schema(
    {
      /*
      |--------------------------------------------------------------------------
      | FIELD IDENTITY
      |--------------------------------------------------------------------------
      */

      key: {
        type: String,
        required: true,
        trim: true,
        lowercase: true,
        match: [
          /^[a-z][a-z0-9_]*$/,
          "Field key must start with a letter and contain only lowercase letters, numbers, and underscores.",
        ],
        maxlength: 60,
      },

      label: {
        type: String,
        required: true,
        trim: true,
        maxlength: 100,
      },

      type: {
        type: String,
        required: true,
        enum: [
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
      },

      /*
      |--------------------------------------------------------------------------
      | FIELD INSTRUCTIONS
      |--------------------------------------------------------------------------
      */

      placeholder: {
        type: String,
        trim: true,
        default: "",
        maxlength: 150,
      },

      helpText: {
        type: String,
        trim: true,
        default: "",
        maxlength: 300,
      },

      defaultValue: {
        type: mongoose.Schema.Types.Mixed,
        default: null,
      },

      /*
      |--------------------------------------------------------------------------
      | VALIDATION SETTINGS
      |--------------------------------------------------------------------------
      */

      isRequired: {
        type: Boolean,
        default: false,
      },

      minLength: {
        type: Number,
        default: null,
        min: 0,
        max: 10000,
      },

      maxLength: {
        type: Number,
        default: null,
        min: 1,
        max: 10000,
      },

      minValue: {
        type: Number,
        default: null,
      },

      maxValue: {
        type: Number,
        default: null,
      },

      /*
      |--------------------------------------------------------------------------
      | SELECT FIELD OPTIONS
      |--------------------------------------------------------------------------
      */

      options: {
        type: [
          dynamicSectionFieldOptionSchema,
        ],
        default: [],
      },

      /*
      |--------------------------------------------------------------------------
      | DISPLAY SETTINGS
      |--------------------------------------------------------------------------
      */

      displayOrder: {
        type: Number,
        default: 0,
        min: 0,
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
      _id: true,
    }
  );

/*
|--------------------------------------------------------------------------
| DYNAMIC SECTION SCHEMA
|--------------------------------------------------------------------------
|
| One document represents one Admin-created section, for example:
| - Courses
| - Achievements
| - Awards
| - Publications
| - Owners
|
| Individual cards/items are stored separately in DynamicSectionItem.
|
*/

const dynamicSectionSchema =
  new mongoose.Schema(
    {
      /*
      |--------------------------------------------------------------------------
      | BASIC SECTION INFORMATION
      |--------------------------------------------------------------------------
      */

      title: {
        type: String,
        required: [
          true,
          "Dynamic section title is required.",
        ],
        trim: true,
        maxlength: [
          120,
          "Dynamic section title cannot exceed 120 characters.",
        ],
      },

      slug: {
        type: String,
        required: [
          true,
          "Dynamic section slug is required.",
        ],
        trim: true,
        lowercase: true,
        maxlength: [
          150,
          "Dynamic section slug cannot exceed 150 characters.",
        ],
        match: [
          /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
          "Slug can contain lowercase letters, numbers, and single hyphens only.",
        ],
      },

      subtitle: {
        type: String,
        trim: true,
        default: "",
        maxlength: [
          250,
          "Subtitle cannot exceed 250 characters.",
        ],
      },

      description: {
        type: String,
        trim: true,
        default: "",
        maxlength: [
          3000,
          "Section description cannot exceed 3000 characters.",
        ],
      },

      /*
      |--------------------------------------------------------------------------
      | CUSTOM FIELD DEFINITIONS
      |--------------------------------------------------------------------------
      |
      | These definitions control which fields are shown in the item form.
      | The actual values are stored in DynamicSectionItem.
      |
      */

      fields: {
        type: [
          dynamicSectionFieldSchema,
        ],
        default: [],
        validate: {
          validator: function (fields) {
            if (!Array.isArray(fields)) {
              return false;
            }

            const activeKeys = fields
              .filter((field) => field && field.isActive !== false)
              .map((field) => String(field.key || "").trim().toLowerCase());

            return (
              activeKeys.length ===
              new Set(activeKeys).size
            );
          },

          message:
            "Active dynamic section field keys must be unique.",
        },
      },

      /*
      |--------------------------------------------------------------------------
      | SECTION DISPLAY SETTINGS
      |--------------------------------------------------------------------------
      */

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
        min: 0,
      },

      /*
      |--------------------------------------------------------------------------
      | SECTION STATUS
      |--------------------------------------------------------------------------
      */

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
|
| If the service does not provide a slug, generate one from the title.
| Unique slug collision handling must be performed by the service layer.
|
*/

dynamicSectionSchema.pre(
  "validate",
  function () {
    if (
      !this.slug &&
      this.title
    ) {
      this.slug = String(this.title)
        .trim()
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    }
  }
);

/*
|--------------------------------------------------------------------------
| INDEXES
|--------------------------------------------------------------------------
*/

dynamicSectionSchema.index(
  {
    slug: 1,
  },
  {
    unique: true,
  }
);

dynamicSectionSchema.index({
  isActive: 1,
  isVisible: 1,
  displayOrder: 1,
});

dynamicSectionSchema.index({
  isActive: 1,
  isFeatured: 1,
  displayOrder: 1,
});

/*
|--------------------------------------------------------------------------
| MODEL
|--------------------------------------------------------------------------
*/

const DynamicSection =
  mongoose.models.DynamicSection ||
  mongoose.model(
    "DynamicSection",
    dynamicSectionSchema
  );

module.exports = DynamicSection;