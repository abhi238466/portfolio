const mongoose = require("mongoose");

/*
|--------------------------------------------------------------------------
| PROFILE LINK SCHEMA
|--------------------------------------------------------------------------
|
| Stores GitHub, LinkedIn, Website and future professional links.
| Brand-specific icons are handled by frontend, not stored in MongoDB.
|
*/

const profileLinkSchema = new mongoose.Schema(
  {
    label: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },

    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
      validate: {
        validator: function (value) {
          if (typeof value !== "string" || !value.trim()) {
            return false;
          }

          const normalizedUrl = value.trim();

          if (this.type === "email") {
            if (/^mailto:/i.test(normalizedUrl)) {
              const email = normalizedUrl
                .slice(7)
                .split("?")[0]
                .trim();

              return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
            }

            if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedUrl)) {
              return true;
            }
          }

          try {
            const parsedUrl = new URL(normalizedUrl);

            return (
              (parsedUrl.protocol === "http:" ||
                parsedUrl.protocol === "https:") &&
              !parsedUrl.username &&
              !parsedUrl.password
            );
          } catch {
            return false;
          }
        },
        message: "Please provide a valid HTTP, HTTPS, or email link.",
      },
    },

    type: {
      type: String,
      enum: [
        "github",
        "linkedin",
        "email",
        "website",
        "other",
      ],
      default: "other",
    },

    visible: {
      type: Boolean,
      default: true,
    },

    displayOrder: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: "Display order must be a non-negative integer.",
      },
    },
  },
  {
    _id: true,
  }
);

/*
|--------------------------------------------------------------------------
| PROFILE PHOTO SCHEMA
|--------------------------------------------------------------------------
|
| Actual image will later be stored in persistent cloud storage
| such as Cloudinary.
|
| MongoDB stores only the cloud reference/URL and metadata.
|
*/

const profilePhotoSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      trim: true,
      default: "",
      validate: {
        validator: function (value) {
          if (!value) {
            return true;
          }

          try {
            const parsedUrl = new URL(value);

            return (
              parsedUrl.protocol === "https:" &&
              parsedUrl.hostname === "res.cloudinary.com" &&
              !parsedUrl.username &&
              !parsedUrl.password &&
              parsedUrl.pathname.includes("/image/upload/")
            );
          } catch {
            return false;
          }
        },
        message: "Profile photo URL must be a secure Cloudinary image URL.",
      },
    },

    publicId: {
      type: String,
      trim: true,
      default: "",
      maxlength: 255,
    },

    resourceType: {
      type: String,
      enum: ["image"],
      default: "image",
    },

    deliveryType: {
      type: String,
      enum: ["upload"],
      default: "upload",
    },

    originalName: {
      type: String,
      trim: true,
      default: "",
      maxlength: 255,
    },

    mimeType: {
      type: String,
      trim: true,
      enum: ["", "image/jpeg", "image/png", "image/webp"],
      default: "",
    },

    size: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: "Profile photo size must be a non-negative integer.",
      },
    },

    visible: {
      type: Boolean,
      default: true,
    },
  },
  {
    _id: false,
  }
);

/*
|--------------------------------------------------------------------------
| RESUME SCHEMA
|--------------------------------------------------------------------------
|
| Current active resume.
| File itself will be stored in persistent cloud storage.
|
*/

const resumeSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      trim: true,
      default: "",
      validate: {
        validator: function (value) {
          if (!value) {
            return true;
          }

          try {
            const parsedUrl = new URL(value);

            return (
              parsedUrl.protocol === "https:" &&
              parsedUrl.hostname === "res.cloudinary.com" &&
              !parsedUrl.username &&
              !parsedUrl.password &&
              parsedUrl.pathname.includes("/raw/authenticated/")
            );
          } catch {
            return false;
          }
        },
        message: "Resume URL must be a secure authenticated Cloudinary PDF URL.",
      },
    },

    publicId: {
      type: String,
      trim: true,
      default: "",
      maxlength: 255,
    },

    /*
    |--------------------------------------------------------------------------
    | CLOUDINARY RESOURCE TYPE
    |--------------------------------------------------------------------------
    |
    | Example:
    | - raw
    | - image
    | - video
    |
    */

    resourceType: {
      type: String,
      enum: ["raw"],
      default: "raw",
    },

    /*
    |--------------------------------------------------------------------------
    | CLOUDINARY DELIVERY TYPE
    |--------------------------------------------------------------------------
    |
    | Example:
    | - upload
    | - authenticated
    |
    */

    deliveryType: {
      type: String,
      enum: ["authenticated"],
      default: "authenticated",
    },

    /*
    |--------------------------------------------------------------------------
    | CLOUDINARY FILE FORMAT
    |--------------------------------------------------------------------------
    |
    | Stored only when available.
    | Empty string prevents forcing a format in signed URLs.
    |
    */

    format: {
      type: String,
      trim: true,
      default: "",
      maxlength: 20,
      lowercase: true,
      validate: {
        validator: (value) => !value || value === "pdf",
        message: "Resume format must be PDF.",
      },
    },

    originalName: {
      type: String,
      trim: true,
      default: "",
      maxlength: 255,
    },

    mimeType: {
      type: String,
      trim: true,
      enum: ["application/pdf"],
      default: "application/pdf",
    },

    size: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: "Resume size must be a non-negative integer.",
      },
    },

    visible: {
      type: Boolean,
      default: true,
    },
  },
  {
    _id: false,
  }
);

/*
|--------------------------------------------------------------------------
| PROFILE VISIBILITY SCHEMA
|--------------------------------------------------------------------------
|
| Controls which professional contact details can appear publicly.
|
*/

const visibilitySchema = new mongoose.Schema(
  {
    email: {
      type: Boolean,
      default: true,
    },

    phone: {
      type: Boolean,
      default: true,
    },

    currentAddress: {
      type: Boolean,
      default: false,
    },

    permanentAddress: {
      type: Boolean,
      default: false,
    },
  },
  {
    _id: false,
  }
);

/*
|--------------------------------------------------------------------------
| PROFILE SCHEMA
|--------------------------------------------------------------------------
*/

const profileSchema = new mongoose.Schema(
  {
    /*
    |--------------------------------------------------------------------------
    | IDENTITY
    |--------------------------------------------------------------------------
    */

    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    headline: {
      type: String,
      trim: true,
      default: "",
      maxlength: 160,
    },

    shortBio: {
      type: String,
      trim: true,
      default: "",
      maxlength: 600,
    },

    /*
    |--------------------------------------------------------------------------
    | PROFILE PHOTO
    |--------------------------------------------------------------------------
    */

    profilePhoto: {
      type: profilePhotoSchema,
      default: null,
    },

    /*
    |--------------------------------------------------------------------------
    | CONTACT INFORMATION
    |--------------------------------------------------------------------------
    */

    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
      maxlength: 254,
      validate: {
        validator: (value) =>
          !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
        message: "Please provide a valid email address.",
      },
    },

    phone: {
      type: String,
      trim: true,
      default: "",
      maxlength: 30,
    },

    currentAddress: {
      type: String,
      trim: true,
      default: "",
      maxlength: 300,
    },

    permanentAddress: {
      type: String,
      trim: true,
      default: "",
      maxlength: 300,
    },

    /*
    |--------------------------------------------------------------------------
    | PROFESSIONAL LINKS
    |--------------------------------------------------------------------------
    */

    links: {
      type: [profileLinkSchema],
      default: [],
    },

    /*
    |--------------------------------------------------------------------------
    | RESUME
    |--------------------------------------------------------------------------
    */

    resume: {
      type: resumeSchema,
      default: null,
    },

    /*
    |--------------------------------------------------------------------------
    | PUBLIC VISIBILITY
    |--------------------------------------------------------------------------
    */

    visibility: {
      type: visibilitySchema,
      default: () => ({}),
    },

    /*
    |--------------------------------------------------------------------------
    | PROFILE STATUS
    |--------------------------------------------------------------------------
    |
    | Allows the admin to keep the profile record active/inactive
    | without deleting the stored information.
    |
    */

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
| SINGLE PROFILE RECORD
|--------------------------------------------------------------------------
|
| This portfolio currently has one public profile.
| The controller/service will enforce the single-record behavior.
|
*/

const Profile = mongoose.model(
  "Profile",
  profileSchema
);

module.exports = Profile;