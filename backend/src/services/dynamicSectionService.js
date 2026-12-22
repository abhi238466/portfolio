const mongoose = require("mongoose");

const DynamicSection = require("../models/DynamicSection");
const DynamicSectionItem = require("../models/DynamicSectionItem");
const {
  deleteCloudinaryAsset,
} = require("./cloudinaryService");

/*
|--------------------------------------------------------------------------
| DYNAMIC SECTION SERVICE
|--------------------------------------------------------------------------
|
| Responsibilities:
| - Validate and normalize section definitions.
| - Validate item values against the section's configured fields.
| - Manage section and item CRUD, visibility, ordering and public queries.
| - Validate links, Cloudinary image metadata and optional item timelines.
| - Clean up removed Cloudinary images after successful database changes.
|
| File uploads themselves are handled by the upload middleware/controller.
| This service accepts only the metadata returned by the trusted upload flow.
|--------------------------------------------------------------------------
*/

const LIMITS = {
  sections: 100,
  itemsPerSection: 200,
  fieldsPerSection: 50,
  linksPerItem: 50,
  imagesPerItem: 30,
  textLength: 5000,
  descriptionLength: 10000,
  linkLabelLength: 150,
  urlLength: 2048,
  publicIdLength: 500,
  altTextLength: 300,
  captionLength: 500,
};

const FIELD_TYPES = [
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
];

const LINK_TYPES = [
  "website",
  "document",
  "social",
  "email",
  "external",
  "other",
];

/*
|--------------------------------------------------------------------------
| ERROR AND NORMALIZATION HELPERS
|--------------------------------------------------------------------------
*/

const createServiceError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const normalizeString = (
  value,
  fieldName,
  maxLength = 1000,
  required = false
) => {
  if (value === undefined || value === null) {
    if (required) {
      throw createServiceError(`${fieldName} is required.`);
    }

    return "";
  }

  if (typeof value !== "string") {
    throw createServiceError(`${fieldName} must be a string.`);
  }

  const normalized = value.trim();

  if (required && !normalized) {
    throw createServiceError(`${fieldName} is required.`);
  }

  if (normalized.length > maxLength) {
    throw createServiceError(
      `${fieldName} cannot exceed ${maxLength} characters.`
    );
  }

  return normalized;
};

const normalizeBoolean = (
  value,
  fieldName,
  defaultValue = false
) => {
  if (value === undefined || value === null || value === "") {
    return defaultValue;
  }

  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;

  throw createServiceError(`${fieldName} must be a boolean.`);
};

const normalizeNumber = (
  value,
  fieldName,
  defaultValue = 0,
  minimum = 0,
  maximum = Number.MAX_SAFE_INTEGER
) => {
  if (value === undefined || value === null || value === "") {
    return defaultValue;
  }

  const number = Number(value);

  if (!Number.isFinite(number)) {
    throw createServiceError(`${fieldName} must be a valid number.`);
  }

  if (number < minimum || number > maximum) {
    throw createServiceError(
      `${fieldName} must be between ${minimum} and ${maximum}.`
    );
  }

  return number;
};

const normalizeDate = (
  value,
  fieldName,
  required = false
) => {
  if (value === undefined || value === null || value === "") {
    if (required) {
      throw createServiceError(`${fieldName} is required.`);
    }

    return null;
  }

  const date = value instanceof Date ? new Date(value) : new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw createServiceError(`${fieldName} must be a valid date.`);
  }

  return date;
};

const normalizeEnum = (
  value,
  fieldName,
  allowedValues,
  defaultValue
) => {
  const normalized = normalizeString(value, fieldName, 100, false);

  if (!normalized) return defaultValue;

  if (!allowedValues.includes(normalized)) {
    throw createServiceError(
      `${fieldName} must be one of: ${allowedValues.join(", ")}.`
    );
  }

  return normalized;
};

const normalizeHttpUrl = (
  value,
  fieldName,
  options = {}
) => {
  const { required = false, allowMailto = false } = options;
  const normalized = normalizeString(
    value,
    fieldName,
    LIMITS.urlLength,
    required
  );

  if (!normalized) return "";

  try {
    const parsed = new URL(normalized);

    const allowedProtocols = allowMailto
      ? ["http:", "https:", "mailto:"]
      : ["http:", "https:"];

    if (!allowedProtocols.includes(parsed.protocol)) {
      throw new Error("Unsupported URL protocol.");
    }

    if (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      !parsed.hostname
    ) {
      throw new Error("Missing URL hostname.");
    }
  } catch {
    throw createServiceError(
      `${fieldName} must be a valid ${
        allowMailto ? "HTTP/HTTPS or mailto" : "HTTP/HTTPS"
      } URL.`
    );
  }

  return normalized;
};

const normalizeSlug = (value, title) => {
  const source = normalizeString(value, "Section slug", 150, false) || title;

  const slug = source
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);

  if (!slug) {
    throw createServiceError(
      "A valid section slug could not be generated from the title."
    );
  }

  return slug;
};

const ensureObject = (value, fieldName) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw createServiceError(`${fieldName} must be a valid object.`);
  }

  return value;
};

const ensureArray = (value, fieldName, maxItems) => {
  if (!Array.isArray(value)) {
    throw createServiceError(`${fieldName} must be an array.`);
  }

  if (value.length > maxItems) {
    throw createServiceError(
      `${fieldName} cannot contain more than ${maxItems} items.`
    );
  }

  return value;
};

const hasOwn = (object, key) =>
  Object.prototype.hasOwnProperty.call(object, key);

const isValidObjectId = (value) =>
  mongoose.Types.ObjectId.isValid(String(value || ""));

/*
|--------------------------------------------------------------------------
| SECTION FIELD DEFINITION VALIDATION
|--------------------------------------------------------------------------
*/

const normalizeFieldOptions = (options, fieldLabel) => {
  if (options === undefined || options === null) return [];

  const list = ensureArray(options, `${fieldLabel} options`, 100);
  const seenValues = new Set();

  return list.map((option, index) => {
    ensureObject(option, `${fieldLabel} option ${index + 1}`);

    const label = normalizeString(
      option.label,
      `${fieldLabel} option ${index + 1} label`,
      100,
      true
    );

    const value = normalizeString(
      option.value,
      `${fieldLabel} option ${index + 1} value`,
      100,
      true
    );

    const normalizedValue = value.toLowerCase();

    if (seenValues.has(normalizedValue)) {
      throw createServiceError(
        `${fieldLabel} contains duplicate option values.`
      );
    }

    seenValues.add(normalizedValue);

    return {
      label,
      value,
      displayOrder: normalizeNumber(
        option.displayOrder,
        `${fieldLabel} option display order`,
        index,
        0
      ),
    };
  });
};

const normalizeFieldDefinitions = (fields = []) => {
  const list = ensureArray(
    fields,
    "Section fields",
    LIMITS.fieldsPerSection
  );

  const seenKeys = new Set();

  return list.map((rawField, index) => {
    ensureObject(rawField, `Field ${index + 1}`);

    const key = normalizeString(
      rawField.key,
      `Field ${index + 1} key`,
      60,
      true
    ).toLowerCase();

    if (!/^[a-z][a-z0-9_]*$/.test(key)) {
      throw createServiceError(
        `Field key "${key}" must start with a letter and contain only letters, numbers or underscores.`
      );
    }

    const normalizedKey = key.toLowerCase();

    if (seenKeys.has(normalizedKey)) {
      throw createServiceError(`Duplicate field key "${key}".`);
    }

    seenKeys.add(normalizedKey);

    const label = normalizeString(
      rawField.label,
      `Field "${key}" label`,
      100,
      true
    );

    const type = normalizeEnum(
      rawField.type,
      `Field "${key}" type`,
      FIELD_TYPES,
      "text"
    );

    const options = normalizeFieldOptions(rawField.options, label);

    if (type === "select" && options.length === 0) {
      throw createServiceError(
        `Select field "${label}" must contain at least one option.`
      );
    }

    // Checkbox fields may be simple Boolean toggles OR configurable choices.
    // When options are supplied, checkboxMode controls single vs multiple choice.
    if (!["select", "checkbox"].includes(type) && options.length > 0) {
      throw createServiceError(
        `Only select and checkbox fields can define options. Field "${label}" is not a choice field.`
      );
    }

    if (type === "checkbox" && options.length > 0 && rawField.checkboxMode &&
        !["single", "multiple"].includes(rawField.checkboxMode)) {
      throw createServiceError(
        `Checkbox field "${label}" mode must be "single" or "multiple".`
      );
    }

    if (type === "checkbox" && options.length === 0 && rawField.checkboxMode) {
      throw createServiceError(
        `Checkbox field "${label}" cannot define a selection mode without options.`
      );
    }

    const minLength =
      rawField.minLength === undefined ||
      rawField.minLength === null ||
      rawField.minLength === ""
        ? null
        : normalizeNumber(
            rawField.minLength,
            `${label} minimum length`,
            0,
            0,
            LIMITS.descriptionLength
          );

    const maxLength =
      rawField.maxLength === undefined ||
      rawField.maxLength === null ||
      rawField.maxLength === ""
        ? null
        : normalizeNumber(
            rawField.maxLength,
            `${label} maximum length`,
            0,
            0,
            LIMITS.descriptionLength
          );

    if (
      minLength !== null &&
      maxLength !== null &&
      minLength > maxLength
    ) {
      throw createServiceError(
        `${label} minimum length cannot exceed maximum length.`
      );
    }

    // Bounds themselves may be negative (e.g. temperature or financial values).
    const normalizeNumericBound = (value, boundName) => {
      if (value === undefined || value === null || value === "") return null;
      const number = Number(value);
      if (!Number.isFinite(number)) {
        throw createServiceError(`${label} ${boundName} must be a valid number.`);
      }
      return number;
    };

    const minValue = normalizeNumericBound(rawField.minValue, "minimum value");
    const maxValue = normalizeNumericBound(rawField.maxValue, "maximum value");

    if (
      minValue !== null &&
      maxValue !== null &&
      minValue > maxValue
    ) {
      throw createServiceError(
        `${label} minimum value cannot exceed maximum value.`
      );
    }

    return {
      key,
      label,
      type,
      placeholder: normalizeString(
        rawField.placeholder,
        `${label} placeholder`,
        200,
        false
      ),
      helpText: normalizeString(
        rawField.helpText,
        `${label} help text`,
        500,
        false
      ),
      defaultValue:
        rawField.defaultValue === undefined
          ? null
          : rawField.defaultValue,
      isRequired: normalizeBoolean(
        rawField.isRequired,
        `${label} required`,
        false
      ),
      minLength,
      maxLength,
      minValue,
      maxValue,
      options,
      checkboxMode:
        type === "checkbox" && options.length > 0
          ? normalizeEnum(
              rawField.checkboxMode,
              `${label} checkbox mode`,
              ["single", "multiple"],
              "multiple"
            )
          : null,
      displayOrder: normalizeNumber(
        rawField.displayOrder,
        `${label} display order`,
        index,
        0
      ),
      isVisible: normalizeBoolean(
        rawField.isVisible,
        `${label} visibility`,
        true
      ),
      isActive: normalizeBoolean(
        rawField.isActive,
        `${label} active status`,
        true
      ),
    };
  });
};

/*
|--------------------------------------------------------------------------
| SECTION PAYLOAD NORMALIZATION
|--------------------------------------------------------------------------
*/

const normalizeSectionPayload = (
  payload = {},
  existingSection = null
) => {
  ensureObject(payload, "Section payload");

  const title = hasOwn(payload, "title")
    ? normalizeString(payload.title, "Section title", 120, true)
    : existingSection?.title || "";

  if (!title) {
    throw createServiceError("Section title is required.");
  }

  const fields = hasOwn(payload, "fields")
    ? normalizeFieldDefinitions(payload.fields)
    : existingSection
      ? existingSection.fields
      : [];

  return {
    title,
    slug: hasOwn(payload, "slug")
      ? normalizeSlug(payload.slug, title)
      : existingSection && !hasOwn(payload, "title")
        ? existingSection.slug
        : normalizeSlug("", title),
    subtitle: hasOwn(payload, "subtitle")
      ? normalizeString(payload.subtitle, "Section subtitle", 250, false)
      : existingSection?.subtitle || "",
    description: hasOwn(payload, "description")
      ? normalizeString(
          payload.description,
          "Section description",
          3000,
          false
        )
      : existingSection?.description || "",
    fields,
    isVisible: hasOwn(payload, "isVisible")
      ? normalizeBoolean(payload.isVisible, "Section visibility", false)
      : existingSection
        ? existingSection.isVisible !== false
        : false,
    isFeatured: hasOwn(payload, "isFeatured")
      ? normalizeBoolean(payload.isFeatured, "Section featured status", false)
      : existingSection?.isFeatured === true,
    displayOrder: hasOwn(payload, "displayOrder")
      ? normalizeNumber(payload.displayOrder, "Section display order", 0, 0)
      : existingSection?.displayOrder || 0,
    isActive: hasOwn(payload, "isActive")
      ? normalizeBoolean(payload.isActive, "Section active status", true)
      : existingSection?.isActive !== false,
  };
};

/*
|--------------------------------------------------------------------------
| FIELD VALUE VALIDATION
|--------------------------------------------------------------------------
*/

const normalizeTextFieldValue = (value, field, fieldName) => {
  if (value === undefined || value === null) {
    if (field.isRequired) {
      throw createServiceError(`${field.label} is required.`);
    }
    return "";
  }

  if (typeof value !== "string") {
    throw createServiceError(`${fieldName} must be text.`);
  }

  const normalized = value.trim();
  const maxLength =
    field.maxLength === null || field.maxLength === undefined
      ? field.type === "textarea"
        ? LIMITS.descriptionLength
        : LIMITS.textLength
      : field.maxLength;

  if (field.isRequired && !normalized) {
    throw createServiceError(`${field.label} is required.`);
  }

  if (field.minLength !== null && normalized.length < field.minLength) {
    throw createServiceError(
      `${field.label} must contain at least ${field.minLength} characters.`
    );
  }

  if (normalized.length > maxLength) {
    throw createServiceError(
      `${field.label} cannot exceed ${maxLength} characters.`
    );
  }

  return normalized;
};

const normalizeFieldValue = (value, field) => {
  const fieldName = field.label;

  switch (field.type) {
    case "text":
    case "textarea":
      return normalizeTextFieldValue(value, field, fieldName);

    case "url":
      return normalizeHttpUrl(value, fieldName, {
        required: field.isRequired,
      });

    case "number": {
      if (value === undefined || value === null || value === "") {
        if (field.isRequired) {
          throw createServiceError(`${fieldName} is required.`);
        }
        return null;
      }

      const number = Number(value);

      if (!Number.isFinite(number)) {
        throw createServiceError(`${fieldName} must be a valid number.`);
      }

      if (field.minValue !== null && number < field.minValue) {
        throw createServiceError(
          `${fieldName} cannot be less than ${field.minValue}.`
        );
      }

      if (field.maxValue !== null && number > field.maxValue) {
        throw createServiceError(
          `${fieldName} cannot be greater than ${field.maxValue}.`
        );
      }

      return number;
    }

    case "date": {
      const date = normalizeDate(value, fieldName, field.isRequired);
      return date;
    }

    case "select": {
      const normalized = normalizeString(
        value,
        fieldName,
        150,
        field.isRequired
      );

      if (
        normalized &&
        !field.options.some((option) => option.value === normalized)
      ) {
        throw createServiceError(
          `${fieldName} must match one of the configured options.`
        );
      }

      return normalized;
    }

    case "checkbox": {
      // No options = ordinary true/false checkbox.
      if (!Array.isArray(field.options) || field.options.length === 0) {
        return normalizeBoolean(value, fieldName, false);
      }

      const allowedValues = new Set(field.options.map((option) => option.value));
      const mode = field.checkboxMode || "multiple";

      if (mode === "single") {
        const selected = normalizeString(value, fieldName, 100, field.isRequired);
        if (selected && !allowedValues.has(selected)) {
          throw createServiceError(
            `${fieldName} must match one of the configured options.`
          );
        }
        return selected;
      }

      if (value === undefined || value === null || value === "") {
        if (field.isRequired) {
          throw createServiceError(`${fieldName} requires at least one selection.`);
        }
        return [];
      }

      const selections = Array.isArray(value) ? value : [value];
      if (selections.length > field.options.length) {
        throw createServiceError(`${fieldName} contains too many selections.`);
      }

      const normalizedSelections = [];
      const seenSelections = new Set();
      selections.forEach((selection) => {
        const normalized = normalizeString(selection, fieldName, 100, true);
        if (!allowedValues.has(normalized)) {
          throw createServiceError(
            `${fieldName} contains an option that is not configured.`
          );
        }
        if (seenSelections.has(normalized)) {
          throw createServiceError(`${fieldName} contains duplicate selections.`);
        }
        seenSelections.add(normalized);
        normalizedSelections.push(normalized);
      });

      if (field.isRequired && normalizedSelections.length === 0) {
        throw createServiceError(`${fieldName} requires at least one selection.`);
      }
      return normalizedSelections;
    }

    case "single-link":
    case "multiple-links":
    case "single-image":
    case "multiple-images":
      // Link and image values are stored in their dedicated metadata arrays.
      return null;

    default:
      throw createServiceError(
        `Unsupported field type "${field.type}" for ${fieldName}.`
      );
  }
};

const normalizeItemValues = (
  values,
  section,
  existingItem = null
) => {
  const incoming = values === undefined
    ? null
    : ensureArray(values, "Item values", LIMITS.fieldsPerSection);

  const valueMap = new Map();

  if (existingItem && Array.isArray(existingItem.values)) {
    existingItem.values.forEach((entry) => {
      valueMap.set(entry.fieldKey, entry.value);
    });
  }

  if (incoming) {
    const incomingKeys = new Set();

    incoming.forEach((entry, index) => {
      ensureObject(entry, `Item value ${index + 1}`);

      const key = normalizeString(
        entry.fieldKey,
        `Item value ${index + 1} fieldKey`,
        60,
        true
      ).toLowerCase();

      if (incomingKeys.has(key)) {
        throw createServiceError(`Duplicate value supplied for field "${key}".`);
      }

      incomingKeys.add(key);
      valueMap.set(key, entry.value);
    });
  }

  const activeFields = section.fields.filter(
    (field) => field.isActive !== false
  );

  const allowedKeys = new Set(activeFields.map((field) => field.key));

  // Reject unknown keys supplied by the client, but silently discard stale
  // stored values for fields that an admin has since removed/deactivated.
  if (incoming) {
    for (const entry of incoming) {
      const key = String(entry.fieldKey || "").trim().toLowerCase();
      if (!allowedKeys.has(key)) {
        throw createServiceError(
          `Field "${key}" does not exist or is inactive in this section.`
        );
      }
    }
  }

  for (const key of valueMap.keys()) {
    if (!allowedKeys.has(key)) valueMap.delete(key);
  }

  const normalizedValues = activeFields.map((field) => {
    const hasValue = valueMap.has(field.key);
    const rawValue = hasValue
      ? valueMap.get(field.key)
      : field.defaultValue;

    const normalizedValue = normalizeFieldValue(rawValue, field);

    return {
      fieldKey: field.key,
      value: normalizedValue,
    };
  });

  return normalizedValues;
};

/*
|--------------------------------------------------------------------------
| LINK METADATA VALIDATION
|--------------------------------------------------------------------------
*/

const normalizeLinks = (links, section, existingItem = null) => {
  const source = links === undefined
    ? existingItem?.links || []
    : ensureArray(links, "Item links", LIMITS.linksPerItem);

  const linkFields = new Map(
    section.fields
      .filter(
        (field) =>
          field.isActive !== false &&
          ["single-link", "multiple-links"].includes(field.type)
      )
      .map((field) => [field.key, field])
  );

  const counts = new Map();

  return source.map((rawLink, index) => {
    ensureObject(rawLink, `Link ${index + 1}`);

    const fieldKey = normalizeString(
      rawLink.fieldKey,
      `Link ${index + 1} field key`,
      60,
      true
    ).toLowerCase();

    const field = linkFields.get(fieldKey);

    if (!field) {
      throw createServiceError(
        `Link ${index + 1} refers to an invalid link field "${fieldKey}".`
      );
    }

    const count = (counts.get(fieldKey) || 0) + 1;
    counts.set(fieldKey, count);

    if (field.type === "single-link" && count > 1) {
      throw createServiceError(
        `Field "${field.label}" accepts only one link.`
      );
    }

    return {
      fieldKey,
      label: normalizeString(
        rawLink.label,
        `Link ${index + 1} label`,
        LIMITS.linkLabelLength,
        false
      ),
      url: normalizeHttpUrl(rawLink.url, `Link ${index + 1} URL`, {
        required: true,
        allowMailto: true,
      }),
      type: normalizeEnum(
        rawLink.type,
        `Link ${index + 1} type`,
        LINK_TYPES,
        "external"
      ),
      displayOrder: normalizeNumber(
        rawLink.displayOrder,
        `Link ${index + 1} display order`,
        index,
        0
      ),
      isVisible: normalizeBoolean(
        rawLink.isVisible,
        `Link ${index + 1} visibility`,
        true
      ),
      isActive: normalizeBoolean(
        rawLink.isActive,
        `Link ${index + 1} active status`,
        true
      ),
    };
  });
};

/*
|--------------------------------------------------------------------------
| CLOUDINARY IMAGE METADATA VALIDATION
|--------------------------------------------------------------------------
*/

const normalizeMedia = (media, section, existingItem = null) => {
  const source = media === undefined
    ? existingItem?.media || []
    : ensureArray(media, "Item images", LIMITS.imagesPerItem);

  const imageFields = new Map(
    section.fields
      .filter(
        (field) =>
          field.isActive !== false &&
          ["single-image", "multiple-images"].includes(field.type)
      )
      .map((field) => [field.key, field])
  );

  const counts = new Map();
  const seenPublicIds = new Set();

  const normalizedMedia = source.map((rawImage, index) => {
    ensureObject(rawImage, `Image ${index + 1}`);

    const fieldKey = normalizeString(
      rawImage.fieldKey,
      `Image ${index + 1} field key`,
      60,
      true
    ).toLowerCase();

    const field = imageFields.get(fieldKey);

    if (!field) {
      throw createServiceError(
        `Image ${index + 1} refers to an invalid image field "${fieldKey}".`
      );
    }

    const count = (counts.get(fieldKey) || 0) + 1;
    counts.set(fieldKey, count);

    if (field.type === "single-image" && count > 1) {
      throw createServiceError(
        `Field "${field.label}" accepts only one image.`
      );
    }

    const publicId = normalizeString(
      rawImage.publicId,
      `Image ${index + 1} Cloudinary public ID`,
      LIMITS.publicIdLength,
      true
    );

    // Dynamic Section assets must belong to this feature's Cloudinary folder.
    // This prevents a forged item payload from attaching unrelated Cloudinary
    // assets that could later be deleted during image replacement or cleanup.
    if (!publicId.startsWith("portfolio/dynamic-sections/")) {
      throw createServiceError(
        `Image ${index + 1} must belong to the Dynamic Sections Cloudinary folder.`
      );
    }

    if (seenPublicIds.has(publicId)) {
      throw createServiceError(
        `Duplicate Cloudinary image "${publicId}" was supplied.`
      );
    }
    seenPublicIds.add(publicId);

    const secureUrl = normalizeHttpUrl(
      rawImage.secureUrl,
      `Image ${index + 1} secure URL`,
      { required: true }
    );

    let hostname;
    try {
      hostname = new URL(secureUrl).hostname.toLowerCase();
    } catch {
      throw createServiceError(
        `Image ${index + 1} must have a valid Cloudinary secure URL.`
      );
    }

    if (
      hostname !== "res.cloudinary.com" &&
      !hostname.endsWith(".res.cloudinary.com")
    ) {
      throw createServiceError(
        `Image ${index + 1} URL must be hosted by Cloudinary.`
      );
    }

    const mimeType = normalizeString(
      rawImage.mimeType,
      `Image ${index + 1} MIME type`,
      100,
      false
    ).toLowerCase();

    if (
      mimeType &&
      !["image/jpeg", "image/png", "image/webp"].includes(mimeType)
    ) {
      throw createServiceError(
        `Image ${index + 1} must be JPG, PNG or WEBP.`
      );
    }

    return {
      fieldKey,
      publicId,
      secureUrl,
      resourceType: "image",
      format: normalizeString(
        rawImage.format,
        `Image ${index + 1} format`,
        20,
        false
      ).toLowerCase(),
      originalName: normalizeString(
        rawImage.originalName,
        `Image ${index + 1} original name`,
        255,
        false
      ),
      mimeType,
      size: normalizeNumber(
        rawImage.size,
        `Image ${index + 1} size`,
        0,
        0
      ),
      width:
        rawImage.width === undefined ||
        rawImage.width === null ||
        rawImage.width === ""
          ? null
          : normalizeNumber(rawImage.width, `Image ${index + 1} width`, 0, 1),
      height:
        rawImage.height === undefined ||
        rawImage.height === null ||
        rawImage.height === ""
          ? null
          : normalizeNumber(rawImage.height, `Image ${index + 1} height`, 0, 1),
      altText: normalizeString(
        rawImage.altText,
        `Image ${index + 1} alt text`,
        LIMITS.altTextLength,
        false
      ),
      caption: normalizeString(
        rawImage.caption,
        `Image ${index + 1} caption`,
        LIMITS.captionLength,
        false
      ),
      displayOrder: normalizeNumber(
        rawImage.displayOrder,
        `Image ${index + 1} display order`,
        index,
        0
      ),
      isPrimary: normalizeBoolean(
        rawImage.isPrimary,
        `Image ${index + 1} primary status`,
        count === 1
      ),
      isVisible: normalizeBoolean(
        rawImage.isVisible,
        `Image ${index + 1} visibility`,
        true
      ),
      isActive: normalizeBoolean(
        rawImage.isActive,
        `Image ${index + 1} active status`,
        true
      ),
    };
  });

  // Keep at most one primary image for each configured image field.
  const primaryByField = new Set();

  normalizedMedia.forEach((image) => {
    if (!image.isPrimary) return;

    if (primaryByField.has(image.fieldKey)) {
      throw createServiceError(
        `Only one primary image is allowed for field "${image.fieldKey}".`
      );
    }

    primaryByField.add(image.fieldKey);
  });

  return normalizedMedia;
};

/*
|--------------------------------------------------------------------------
| TIMELINE VALIDATION
|--------------------------------------------------------------------------
*/

const normalizeTimeline = (timeline, existingItem = null) => {
  const source = timeline === undefined
    ? existingItem?.timeline || {}
    : ensureObject(timeline, "Item timeline");

  const enabled = normalizeBoolean(
    source.enabled,
    "Timeline enabled",
    false
  );

  const startLabel = normalizeString(
    source.startLabel,
    "Timeline start label",
    100,
    false
  );
  const endLabel = normalizeString(
    source.endLabel,
    "Timeline end label",
    100,
    false
  );
  const description = normalizeString(
    source.description,
    "Timeline description",
    1000,
    false
  );

  if (!enabled) {
    return {
      enabled: false,
      startDate: null,
      endDate: null,
      status: "not-started",
      progressPercentage: 0,
      isOngoing: false,
      startLabel,
      endLabel,
      description,
    };
  }

  const legacyIsOngoing = normalizeBoolean(
    source.isOngoing,
    "Timeline ongoing status",
    false
  );
  const status = source.status ||
    (legacyIsOngoing
      ? "present"
      : source.endDate
        ? "completed"
        : "not-started");

  const allowedStatuses = [
    "not-started",
    "in-progress",
    "completed",
    "discontinued",
    "present",
  ];

  if (!allowedStatuses.includes(status)) {
    throw createServiceError("Invalid timeline status.");
  }

  const isActive = ["in-progress", "present"].includes(status);
  const isTerminal = ["completed", "discontinued"].includes(status);
  const startDate = normalizeDate(
    source.startDate,
    "Timeline start date",
    true
  );

  const endDate = isTerminal
    ? normalizeDate(source.endDate, "Timeline end date", true)
    : null;

  if (endDate && endDate < startDate) {
    throw createServiceError(
      "Timeline end date cannot be earlier than its start date."
    );
  }

  let progressPercentage = null;
  if (status === "not-started") {
    progressPercentage = 0;
  } else if (status === "completed") {
    progressPercentage = 100;
  } else if (
    source.progressPercentage !== undefined &&
    source.progressPercentage !== null &&
    source.progressPercentage !== ""
  ) {
    progressPercentage = Number(source.progressPercentage);
    if (
      !Number.isFinite(progressPercentage) ||
      progressPercentage < 0 ||
      progressPercentage > 100
    ) {
      throw createServiceError(
        "Timeline progress must be a number between 0 and 100."
      );
    }
  }

  return {
    enabled: true,
    startDate,
    endDate,
    status,
    progressPercentage,
    isOngoing: isActive,
    startLabel,
    endLabel,
    description,
  };
};

/*
|--------------------------------------------------------------------------
| ITEM PAYLOAD NORMALIZATION
|--------------------------------------------------------------------------
*/

const normalizeItemPayload = (
  payload = {},
  section,
  existingItem = null,
  options = {}
) => {
  ensureObject(payload, "Item payload");

  const normalizedValues = normalizeItemValues(
    payload.values,
    section,
    existingItem
  );

  const links = normalizeLinks(
    payload.links,
    section,
    existingItem
  );

  const media = normalizeMedia(
    payload.media,
    section,
    existingItem
  );

  // Required link/image fields are stored outside `values`. A new item must
  // exist in MongoDB before it has an ID for the Cloudinary upload routes.
  // Creation and hidden draft edits may therefore temporarily omit them.
  const allowIncompleteRequiredAssets =
    options.allowIncompleteRequiredAssets === true;

  const missingRequiredAssets = section.fields.filter(
    (field) =>
      field.isActive !== false &&
      field.isRequired &&
      ["single-link", "multiple-links", "single-image", "multiple-images"].includes(
        field.type
      ) &&
      !(
        ["single-link", "multiple-links"].includes(field.type)
          ? links
          : media
      ).some((entry) => entry.fieldKey === field.key)
  );

  if (!allowIncompleteRequiredAssets && missingRequiredAssets.length > 0) {
    throw createServiceError(
      `${missingRequiredAssets[0].label} is required.`
    );
  }

  const hasMissingRequiredAssets = missingRequiredAssets.length > 0;
  // New items are drafts by default. Publishing must be an explicit action.
  const requestedVisibility = hasOwn(payload, "isVisible")
    ? normalizeBoolean(payload.isVisible, "Item visibility", false)
    : existingItem
      ? existingItem.isVisible === true
      : false;

  if (hasMissingRequiredAssets && requestedVisibility) {
    if (!allowIncompleteRequiredAssets) {
      throw createServiceError(
        `${missingRequiredAssets[0].label} is required before this item can be visible.`
      );
    }
  }

  return {
    section: section._id,
    values: normalizedValues,
    links,
    media,
    timeline: normalizeTimeline(payload.timeline, existingItem),
    isVisible: hasMissingRequiredAssets ? false : requestedVisibility,
    isFeatured: hasOwn(payload, "isFeatured")
      ? normalizeBoolean(payload.isFeatured, "Item featured status", false)
      : existingItem?.isFeatured === true,
    isActive: hasOwn(payload, "isActive")
      ? normalizeBoolean(payload.isActive, "Item active status", true)
      : existingItem?.isActive !== false,
    displayOrder: hasOwn(payload, "displayOrder")
      ? normalizeNumber(payload.displayOrder, "Item display order", 0, 0)
      : existingItem?.displayOrder || 0,
  };
};

/*
|--------------------------------------------------------------------------
| CLOUDINARY CLEANUP HELPERS
|--------------------------------------------------------------------------
*/

const getMediaPublicIds = (media = []) =>
  media
    .map((image) => image?.publicId)
    .filter(Boolean);

const deleteCloudinaryImagesSafely = async (images = []) => {
  const uniqueImages = new Map();

  images.forEach((image) => {
    if (image?.publicId) {
      uniqueImages.set(image.publicId, image);
    }
  });

  const failures = [];

  for (const image of uniqueImages.values()) {
    try {
      await deleteCloudinaryAsset(
        image.publicId,
        image.resourceType || "image",
        "upload"
      );
    } catch (error) {
      failures.push({
        publicId: image.publicId,
        message: error.message,
      });

      // The database operation has already succeeded. Log cleanup failures
      // so an operator can retry cleanup without losing the saved item.
      console.error(
        `[DynamicSection] Cloudinary cleanup failed for ${image.publicId}:`,
        error.message
      );
    }
  }

  return failures;
};

const cleanupRemovedImages = async (oldMedia = [], newMedia = []) => {
  const retainedIds = new Set(getMediaPublicIds(newMedia));

  const removed = oldMedia.filter(
    (image) => image?.publicId && !retainedIds.has(image.publicId)
  );

  return deleteCloudinaryImagesSafely(removed);
};

/*
|--------------------------------------------------------------------------
| POPULATION / PUBLIC SANITIZATION
|--------------------------------------------------------------------------
*/

const toPlainObject = (document) =>
  document && typeof document.toObject === "function"
    ? document.toObject()
    : document;

const sanitizeItemForPublic = (item, visibleFieldKeys = null) => {
  if (!item) return null;

  const data = toPlainObject(item);
  const allowedKeys = visibleFieldKeys
    ? new Set(visibleFieldKeys)
    : null;

  return {
    id: data._id,
    section: data.section,
    values: (data.values || []).filter(
      (entry) => entry && (!allowedKeys || allowedKeys.has(entry.fieldKey))
    ),
    links: (data.links || [])
      .filter((link) =>
        link.isActive !== false &&
        link.isVisible !== false &&
        (!allowedKeys || allowedKeys.has(link.fieldKey))
      )
      .sort((a, b) => a.displayOrder - b.displayOrder),
    media: (data.media || [])
      .filter((image) =>
        image.isActive !== false &&
        image.isVisible !== false &&
        (!allowedKeys || allowedKeys.has(image.fieldKey))
      )
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((image) => ({
        fieldKey: image.fieldKey,
        publicId: image.publicId,
        secureUrl: image.secureUrl,
        format: image.format,
        width: image.width,
        height: image.height,
        altText: image.altText,
        caption: image.caption,
        displayOrder: image.displayOrder,
        isPrimary: image.isPrimary,
      })),
    timeline: data.timeline,
    isVisible: data.isVisible,
    isFeatured: data.isFeatured,
    displayOrder: data.displayOrder,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
};

const sanitizeSectionForPublic = (section, items = []) => {
  if (!section) return null;

  const data = toPlainObject(section);

  return {
    id: data._id,
    title: data.title,
    slug: data.slug,
    subtitle: data.subtitle,
    description: data.description,
    fields: (data.fields || [])
      .filter((field) => field.isActive !== false && field.isVisible !== false)
      .map((field) => ({
        key: field.key,
        label: field.label,
        type: field.type,
        placeholder: field.placeholder,
        helpText: field.helpText,
        isRequired: field.isRequired,
        options: field.options,
        checkboxMode: field.checkboxMode || null,
        displayOrder: field.displayOrder,
      }))
      .sort((a, b) => a.displayOrder - b.displayOrder),
    isFeatured: data.isFeatured,
    displayOrder: data.displayOrder,
    items: items.map((item) =>
      sanitizeItemForPublic(
        item,
        (data.fields || [])
          .filter((field) => field.isActive !== false && field.isVisible !== false)
          .map((field) => field.key)
      )
    ),
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
};

/*
|--------------------------------------------------------------------------
| SECTION LOOKUPS
|--------------------------------------------------------------------------
*/

const getSectionById = async (sectionId) => {
  if (!isValidObjectId(sectionId)) {
    throw createServiceError("Invalid dynamic section ID.", 400);
  }

  const section = await DynamicSection.findById(sectionId);

  if (!section) {
    throw createServiceError("Dynamic section not found.", 404);
  }

  return section;
};

const getActiveSectionById = async (sectionId) => {
  const section = await getSectionById(sectionId);

  if (section.isActive === false) {
    throw createServiceError("This dynamic section is inactive.", 409);
  }

  return section;
};

const getItemById = async (itemId) => {
  if (!isValidObjectId(itemId)) {
    throw createServiceError("Invalid dynamic item ID.", 400);
  }

  const item = await DynamicSectionItem.findById(itemId);

  if (!item) {
    throw createServiceError("Dynamic section item not found.", 404);
  }

  return item;
};

/*
|--------------------------------------------------------------------------
| ADMIN: SECTION CRUD
|--------------------------------------------------------------------------
*/

const getAdminSections = async () => {
  return DynamicSection.find()
    .sort({ displayOrder: 1, createdAt: -1 })
    .limit(LIMITS.sections)
    .lean();
};

const getAdminSectionById = async (sectionId) => {
  return getSectionById(sectionId);
};

const createSection = async (payload) => {
  const normalized = normalizeSectionPayload(payload);

  try {
    return await DynamicSection.create(normalized);
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "A dynamic section with this slug already exists.",
        409
      );
    }
    throw error;
  }
};

const updateSection = async (sectionId, payload) => {
  const section = await getSectionById(sectionId);
  const normalized = normalizeSectionPayload(payload, section);

  try {
    Object.assign(section, normalized);
    await section.save();
    return section;
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "A dynamic section with this slug already exists.",
        409
      );
    }
    throw error;
  }
};

const updateSectionStatus = async (
  sectionId,
  payload = {}
) => {
  const section = await getSectionById(sectionId);

  if (hasOwn(payload, "isActive")) {
    section.isActive = normalizeBoolean(
      payload.isActive,
      "Section active status"
    );
  }

  if (hasOwn(payload, "isVisible")) {
    section.isVisible = normalizeBoolean(
      payload.isVisible,
      "Section visibility"
    );
  }

  await section.save();
  return section;
};

const reorderSections = async (orderedIds) => {
  const ids = ensureArray(orderedIds, "Ordered section IDs", LIMITS.sections);

  if (ids.length === 0) return [];

  const uniqueIds = new Set(ids.map(String));
  if (uniqueIds.size !== ids.length || ids.some((id) => !isValidObjectId(id))) {
    throw createServiceError(
      "Section order must contain unique, valid section IDs."
    );
  }

  const sections = await DynamicSection.find({
    _id: { $in: ids },
  });

  if (sections.length !== ids.length) {
    throw createServiceError(
      "One or more sections in the requested order were not found.",
      404
    );
  }

  const operations = ids.map((id, index) => ({
    updateOne: {
      filter: { _id: id },
      update: { $set: { displayOrder: index } },
    },
  }));

  await DynamicSection.bulkWrite(operations);

  return getAdminSections();
};

const deleteSection = async (sectionId) => {
  const section = await getSectionById(sectionId);
  const items = await DynamicSectionItem.find({ section: section._id })
    .select("media")
    .lean();

  const mediaToDelete = items.flatMap((item) => item.media || []);

  // Delete dependent records first. If this fails, leave the section intact.
  await DynamicSectionItem.deleteMany({ section: section._id });
  await DynamicSection.deleteOne({ _id: section._id });

  const cleanupFailures = await deleteCloudinaryImagesSafely(mediaToDelete);

  return {
    deleted: true,
    sectionId: String(section._id),
    deletedItems: items.length,
    cleanupFailures,
  };
};

/*
|--------------------------------------------------------------------------
| ADMIN: ITEM CRUD
|--------------------------------------------------------------------------
*/

const getAdminItems = async (sectionId) => {
  const section = await getSectionById(sectionId);

  return DynamicSectionItem.find({ section: section._id })
    .sort({ displayOrder: 1, createdAt: -1 })
    .limit(LIMITS.itemsPerSection);
};

const getAdminItemById = async (itemId) => {
  return getItemById(itemId);
};

const createItem = async (sectionId, payload) => {
  const section = await getActiveSectionById(sectionId);

  // Create the MongoDB item first so it receives an ID. The frontend can then
  // upload required single/multiple images through the protected item routes.
  // Missing required links/images keep the item hidden until the admin finishes
  // configuring it and explicitly publishes it.
  const normalized = normalizeItemPayload(payload, section, null, {
    allowIncompleteRequiredAssets: true,
  });

  return DynamicSectionItem.create(normalized);
};

const updateItem = async (itemId, payload) => {
  const item = await getItemById(itemId);
  const section = await getSectionById(item.section);

  const normalized = normalizeItemPayload(
    payload,
    section,
    item,
    {
      // Hidden items are drafts. They can be edited and receive their required
      // assets over multiple requests; visible items must remain valid.
      allowIncompleteRequiredAssets: item.isVisible === false,
    }
  );

  const previousMedia = item.media || [];

  Object.assign(item, normalized);
  await item.save();

  const cleanupFailures = await cleanupRemovedImages(
    previousMedia,
    item.media || []
  );

  // Non-blocking cleanup status is attached for controller logging/debugging.
  item._cloudinaryCleanupFailures = cleanupFailures;

  return item;
};

const assertRequiredItemAssets = (item, section) => {
  const requiredAssetFields = (section.fields || []).filter(
    (field) =>
      field.isActive !== false &&
      field.isRequired &&
      ["single-link", "multiple-links", "single-image", "multiple-images"].includes(
        field.type
      )
  );

  for (const field of requiredAssetFields) {
    const source = ["single-link", "multiple-links"].includes(field.type)
      ? item.links || []
      : item.media || [];

    if (!source.some((entry) => entry.fieldKey === field.key)) {
      throw createServiceError(
        `${field.label} is required before this item can be made visible.`
      );
    }
  }
};

const updateItemStatus = async (itemId, payload = {}) => {
  const item = await getItemById(itemId);

  if (
    hasOwn(payload, "isVisible") &&
    normalizeBoolean(payload.isVisible, "Item visibility", false)
  ) {
    const section = await getSectionById(item.section);
    assertRequiredItemAssets(item, section);
  }

  if (hasOwn(payload, "isActive")) {
    item.isActive = normalizeBoolean(
      payload.isActive,
      "Item active status"
    );
  }

  if (hasOwn(payload, "isVisible")) {
    item.isVisible = normalizeBoolean(
      payload.isVisible,
      "Item visibility"
    );
  }

  if (hasOwn(payload, "isFeatured")) {
    item.isFeatured = normalizeBoolean(
      payload.isFeatured,
      "Item featured status"
    );
  }

  await item.save();
  return item;
};

const reorderItems = async (sectionId, orderedIds) => {
  const section = await getSectionById(sectionId);
  const ids = ensureArray(
    orderedIds,
    "Ordered item IDs",
    LIMITS.itemsPerSection
  );

  if (ids.length === 0) return [];

  const uniqueIds = new Set(ids.map(String));
  if (uniqueIds.size !== ids.length || ids.some((id) => !isValidObjectId(id))) {
    throw createServiceError(
      "Item order must contain unique, valid item IDs."
    );
  }

  const items = await DynamicSectionItem.find({
    _id: { $in: ids },
    section: section._id,
  });

  if (items.length !== ids.length) {
    throw createServiceError(
      "One or more items do not belong to this section or were not found.",
      404
    );
  }

  const operations = ids.map((id, index) => ({
    updateOne: {
      filter: { _id: id, section: section._id },
      update: { $set: { displayOrder: index } },
    },
  }));

  await DynamicSectionItem.bulkWrite(operations);

  return getAdminItems(section._id);
};

const deleteItem = async (itemId) => {
  const item = await getItemById(itemId);
  const mediaToDelete = item.media || [];

  await DynamicSectionItem.deleteOne({ _id: item._id });

  const cleanupFailures = await deleteCloudinaryImagesSafely(mediaToDelete);

  return {
    deleted: true,
    itemId: String(item._id),
    cleanupFailures,
  };
};

/*
|--------------------------------------------------------------------------
| PUBLIC QUERIES
|--------------------------------------------------------------------------
*/

const getPublicSections = async () => {
  const sections = await DynamicSection.find({
    isActive: true,
    isVisible: true,
  })
    .sort({ displayOrder: 1, createdAt: -1 })
    .limit(LIMITS.sections)
    .lean();

  if (sections.length === 0) return [];

  const sectionIds = sections.map((section) => section._id);

  const groupedItems = await DynamicSectionItem.aggregate([
    {
      $match: {
        section: { $in: sectionIds },
        isActive: true,
        isVisible: true,
      },
    },
    {
      $sort: {
        displayOrder: 1,
        createdAt: -1,
      },
    },
    {
      $group: {
        _id: "$section",
        items: { $push: "$$ROOT" },
      },
    },
    {
      $project: {
        items: { $slice: ["$items", LIMITS.itemsPerSection] },
      },
    },
  ]);

  const itemsBySection = new Map(
    groupedItems.map((group) => [String(group._id), group.items])
  );

  return sections.map((section) =>
    sanitizeSectionForPublic(
      section,
      itemsBySection.get(String(section._id)) || []
    )
  );
};

const getPublicSectionBySlug = async (slug) => {
  const normalizedSlug = normalizeString(
    slug,
    "Section slug",
    120,
    true
  )
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "");

  const section = await DynamicSection.findOne({
    slug: normalizedSlug,
    isActive: true,
    isVisible: true,
  }).lean();

  if (!section) {
    throw createServiceError("Dynamic section not found.", 404);
  }

  const items = await DynamicSectionItem.find({
    section: section._id,
    isActive: true,
    isVisible: true,
  })
    .sort({ displayOrder: 1, createdAt: -1 })
    .limit(LIMITS.itemsPerSection)
    .lean();

  return sanitizeSectionForPublic(section, items);
};

const getPublicItemById = async (itemId) => {
  if (!isValidObjectId(itemId)) {
    throw createServiceError("Invalid dynamic item ID.", 400);
  }

  const item = await DynamicSectionItem.findOne({
    _id: itemId,
    isActive: true,
    isVisible: true,
  }).lean();

  if (!item) {
    throw createServiceError("Dynamic section item not found.", 404);
  }

  const section = await DynamicSection.findOne({
    _id: item.section,
    isActive: true,
    isVisible: true,
  }).lean();

  if (!section) {
    throw createServiceError("Dynamic section item not found.", 404);
  }

  const visibleFieldKeys = (section.fields || [])
    .filter((field) => field.isActive !== false && field.isVisible !== false)
    .map((field) => field.key);

  return sanitizeItemForPublic(item, visibleFieldKeys);
};

/*
|--------------------------------------------------------------------------
| EXPORTS
|--------------------------------------------------------------------------
*/

module.exports = {
  LIMITS,
  FIELD_TYPES,

  // Section operations
  getAdminSections,
  getAdminSectionById,
  createSection,
  updateSection,
  updateSectionStatus,
  reorderSections,
  deleteSection,

  // Item operations
  getAdminItems,
  getAdminItemById,
  createItem,
  updateItem,
  updateItemStatus,
  reorderItems,
  deleteItem,

  // Public operations
  getPublicSections,
  getPublicSectionBySlug,
  getPublicItemById,

  // Reusable validation / sanitization
  normalizeSectionPayload,
  normalizeFieldDefinitions,
  normalizeItemPayload,
  assertRequiredItemAssets,
  sanitizeItemForPublic,
  sanitizeSectionForPublic,
};