import React, { useEffect, useMemo, useState } from "react";
import "./DynamicFieldEditor.css";

/*
|--------------------------------------------------------------------------
| Dynamic Sections - Dynamic Field Editor
|--------------------------------------------------------------------------
|
| Controlled field-definition editor.
|
| Parent component contract:
| <DynamicFieldEditor
|   fields={sectionFields}
|   onChange={(nextFields) => setSectionFields(nextFields)}
|   disabled={false}
| />
|
| Field definition shape:
| {
|   key: "course_name",
|   label: "Course Name",
|   type: "text",
|   placeholder: "",
|   helpText: "",
|   defaultValue: "",
|   isRequired: false,
|   minLength: null,
|   maxLength: null,
|   minValue: null,
|   maxValue: null,
|   options: [],
|   displayOrder: 0,
|   isVisible: true,
|   isActive: true
| }
|
| This component edits field definitions only. It does not upload images
| or save directly to the API; the parent owns persistence and API calls.
|--------------------------------------------------------------------------
*/

const FIELD_TYPES = [
  { value: "text", label: "Short text", description: "Names, titles and short values." },
  { value: "textarea", label: "Long text", description: "Descriptions and detailed content." },
  { value: "url", label: "URL", description: "A single web address." },
  { value: "number", label: "Number", description: "Numeric values, scores or quantities." },
  { value: "date", label: "Date", description: "A calendar date." },
  { value: "select", label: "Select", description: "Choose one option from a list." },
  { value: "checkbox", label: "Checkbox", description: "A true / false value." },
  { value: "single-link", label: "Single link", description: "A labelled link." },
  { value: "multiple-links", label: "Multiple links", description: "Several labelled links." },
  { value: "single-image", label: "Single image", description: "One image uploaded to Cloudinary." },
  { value: "multiple-images", label: "Multiple images", description: "An image gallery uploaded to Cloudinary." },
];

const OPTION_FIELD_TYPES = new Set(["select", "checkbox"]);
const TEXT_LIMIT_TYPES = new Set(["text", "textarea"]);
const NUMBER_LIMIT_TYPES = new Set(["number"]);
const MEDIA_FIELD_TYPES = new Set(["single-image", "multiple-images"]);
const LINK_FIELD_TYPES = new Set(["url", "single-link", "multiple-links"]);

const createEmptyField = (displayOrder = 0) => ({
  key: "",
  label: "",
  type: "text",
  placeholder: "",
  helpText: "",
  defaultValue: "",
  isRequired: false,
  minLength: null,
  maxLength: null,
  minValue: null,
  maxValue: null,
  options: [],
  displayOrder,
  isVisible: true,
  isActive: true,
  checkboxMode: "single",
});

const normalizeField = (field, index) => ({
  ...createEmptyField(index),
  ...(field || {}),
  key: typeof field?.key === "string" ? field.key : "",
  label: typeof field?.label === "string" ? field.label : "",
  type: FIELD_TYPES.some((type) => type.value === field?.type)
    ? field.type
    : "text",
  checkboxMode: field?.checkboxMode === "multiple" ? "multiple" : "single",
  options: Array.isArray(field?.options)
    ? field.options.map((option) => ({
        label: typeof option?.label === "string" ? option.label : "",
        value: typeof option?.value === "string" ? option.value : "",
        displayOrder: Number.isFinite(Number(option?.displayOrder))
          ? Number(option.displayOrder)
          : 0,
      }))
    : [],
  defaultValue:
    field?.type === "checkbox"
      ? (field?.checkboxMode === "multiple"
          ? (Array.isArray(field?.defaultValue) ? field.defaultValue : [])
          : (field?.options?.length
              ? (typeof field?.defaultValue === "string" ? field.defaultValue : "")
              : Boolean(field?.defaultValue)))
      : (field?.defaultValue ?? ""),
  isRequired: Boolean(field?.isRequired),
  isVisible: field?.isVisible !== false,
  isActive: field?.isActive !== false,
  displayOrder: index,
});

const makeFieldKey = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 50);

const toNullableNumber = (value) => {
  if (value === "" || value === null || value === undefined) {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const DynamicFieldEditor = ({
  fields = [],
  onChange,
  disabled = false,
  maxFields = 50,
  className = "",
}) => {
  const normalizedFields = useMemo(
    () =>
      (Array.isArray(fields) ? fields : []).map((field, index) =>
        normalizeField(field, index)
      ),
    [fields]
  );

  const [draftFields, setDraftFields] = useState(normalizedFields);
  const [editingIndex, setEditingIndex] = useState(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [draft, setDraft] = useState(createEmptyField());
  const [optionLabel, setOptionLabel] = useState("");
  const [optionValue, setOptionValue] = useState("");
  const [optionEditingIndex, setOptionEditingIndex] = useState(null);
  const [deleteIndex, setDeleteIndex] = useState(null);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    setDraftFields(normalizedFields);
  }, [normalizedFields]);

  const updateParent = (nextFields) => {
    const orderedFields = nextFields.map((field, index) => ({
      ...field,
      displayOrder: index,
    }));

    setDraftFields(orderedFields);

    if (typeof onChange === "function") {
      onChange(orderedFields);
    }
  };

  const startAdd = () => {
    if (disabled || draftFields.length >= maxFields) {
      return;
    }

    setEditingIndex(null);
    setIsEditorOpen(true);
    setDraft(createEmptyField(draftFields.length));
    setOptionLabel("");
    setOptionValue("");
    setOptionEditingIndex(null);
    setDeleteIndex(null);
    setFormError("");
  };

  const startEdit = (index) => {
    if (disabled) {
      return;
    }

    setEditingIndex(index);
    setIsEditorOpen(true);
    setDraft(normalizeField(draftFields[index], index));
    setOptionLabel("");
    setOptionValue("");
    setOptionEditingIndex(null);
    setDeleteIndex(null);
    setFormError("");
  };

  const closeEditor = () => {
    setEditingIndex(null);
    setIsEditorOpen(false);
    setDraft(createEmptyField(draftFields.length));
    setOptionLabel("");
    setOptionValue("");
    setOptionEditingIndex(null);
    setDeleteIndex(null);
    setFormError("");
  };

  const updateDraft = (name, value) => {
    setDraft((current) => {
      const next = { ...current, [name]: value };

      if (name === "label" && (!current.key || current.key === makeFieldKey(current.label))) {
        next.key = makeFieldKey(value);
      }

      if (name === "type") {
        next.options = OPTION_FIELD_TYPES.has(value) ? current.options || [] : [];
        next.checkboxMode = value === "checkbox" ? (current.checkboxMode || "single") : "single";
        next.defaultValue = value === "checkbox" ? false : "";
        next.minLength = null;
        next.maxLength = null;
        next.minValue = null;
        next.maxValue = null;
      }

      if (name === "checkboxMode") {
        next.defaultValue = value === "multiple"
          ? (Array.isArray(current.defaultValue)
              ? current.defaultValue
              : (current.defaultValue ? [String(current.defaultValue)] : []))
          : (Array.isArray(current.defaultValue)
              ? (current.defaultValue[0] || "")
              : (typeof current.defaultValue === "string" ? current.defaultValue : ""));
      }

      return next;
    });
  };

  const addOption = () => {
    const label = optionLabel.trim();
    const value = (optionValue.trim() || makeFieldKey(label)).slice(0, 80);

    if (!label || !value) {
      setFormError("Option label aur value dono required hain.");
      return;
    }

    const duplicate = draft.options.some(
      (option, index) =>
        index !== optionEditingIndex &&
        (option.value.toLowerCase() === value.toLowerCase() ||
          option.label.toLowerCase() === label.toLowerCase())
    );

    if (duplicate) {
      setFormError("Ye option pehle se maujood hai.");
      return;
    }

    setDraft((current) => {
      const options = [...current.options];
      const nextOption = { label, value, displayOrder: optionEditingIndex ?? options.length };
      if (optionEditingIndex === null) options.push(nextOption);
      else options[optionEditingIndex] = nextOption;
      return {
        ...current,
        options: options.map((option, index) => ({ ...option, displayOrder: index })),
      };
    });

    setOptionLabel("");
    setOptionValue("");
    setOptionEditingIndex(null);
    setFormError("");
  };

  const editOption = (index) => {
    const option = draft.options[index];
    if (!option || disabled) return;
    setOptionEditingIndex(index);
    setOptionLabel(option.label);
    setOptionValue(option.value);
    setFormError("");
  };

  const removeOption = (index) => {
    const removed = draft.options[index];
    setDraft((current) => {
      const options = current.options
        .filter((_, optionIndex) => optionIndex !== index)
        .map((option, optionIndex) => ({ ...option, displayOrder: optionIndex }));
      let defaultValue = current.defaultValue;
      if (current.type === "checkbox" && removed) {
        defaultValue = current.checkboxMode === "multiple"
          ? (Array.isArray(defaultValue) ? defaultValue.filter((value) => String(value) !== removed.value) : [])
          : (String(defaultValue || "") === removed.value ? "" : defaultValue);
        if (options.length === 0) defaultValue = false;
      }
      return { ...current, options, defaultValue };
    });
    if (optionEditingIndex === index) {
      setOptionEditingIndex(null);
      setOptionLabel("");
      setOptionValue("");
    }
  };

  const validateDraft = () => {
    const label = draft.label.trim();
    const key = makeFieldKey(draft.key || label);

    if (!label) {
      return "Field label required hai.";
    }

    if (!key) {
      return "Valid field key enter karo.";
    }

    if (!/^[a-z][a-z0-9_]*$/.test(key)) {
      return "Field key lowercase letter se start honi chahiye; letters, numbers aur underscore use karo.";
    }

    const duplicate = draftFields.some(
      (field, index) =>
        index !== editingIndex &&
        field.key.toLowerCase() === key.toLowerCase()
    );

    if (duplicate) {
      return "Is field key ka field pehle se bana hua hai.";
    }

    if (!FIELD_TYPES.some((type) => type.value === draft.type)) {
      return "Valid field type select karo.";
    }

    if (draft.type === "select" && draft.options.length === 0) {
      return `${draft.type === "select" ? "Select" : "Configurable checkbox"} field ke liye kam se kam ek option add karo.`;
    }

    if (draft.type === "checkbox" && !["single", "multiple"].includes(draft.checkboxMode)) {
      return "Checkbox selection mode valid nahi hai.";
    }

    if (draft.type === "checkbox" && draft.options.length) {
      const allowed = new Set(draft.options.map((option) => option.value));
      if (draft.checkboxMode === "multiple" && Array.isArray(draft.defaultValue) &&
          draft.defaultValue.some((value) => !allowed.has(String(value)))) {
        return "Default selections configured options mein se hone chahiye.";
      }
      if (draft.checkboxMode === "single" && draft.defaultValue &&
          !allowed.has(String(draft.defaultValue))) {
        return "Default option configured options mein se select karein.";
      }
    }

    if (TEXT_LIMIT_TYPES.has(draft.type)) {
      const minLength = toNullableNumber(draft.minLength);
      const maxLength = toNullableNumber(draft.maxLength);

      if (minLength !== null && (!Number.isInteger(minLength) || minLength < 0)) {
        return "Minimum length 0 ya usse bada poora number hona chahiye.";
      }

      if (maxLength !== null && (!Number.isInteger(maxLength) || maxLength < 0)) {
        return "Maximum length 0 ya usse bada poora number hona chahiye.";
      }

      if (minLength !== null && maxLength !== null && minLength > maxLength) {
        return "Minimum length, maximum length se zyada nahi ho sakti.";
      }
    }

    if (
      NUMBER_LIMIT_TYPES.has(draft.type) &&
      draft.minValue !== null &&
      draft.maxValue !== null &&
      Number(draft.minValue) > Number(draft.maxValue)
    ) {
      return "Minimum value, maximum value se zyada nahi ho sakti.";
    }

    return "";
  };

  const saveDraft = (event) => {
    event.preventDefault();

    if (disabled) {
      return;
    }

    const validationError = validateDraft();

    if (validationError) {
      setFormError(validationError);
      return;
    }

    const key = makeFieldKey(draft.key || draft.label);
    const nextField = {
      ...draft,
      key,
      label: draft.label.trim(),
      placeholder: draft.placeholder.trim(),
      helpText: draft.helpText.trim(),
      minLength: TEXT_LIMIT_TYPES.has(draft.type)
        ? toNullableNumber(draft.minLength)
        : null,
      maxLength: TEXT_LIMIT_TYPES.has(draft.type)
        ? toNullableNumber(draft.maxLength)
        : null,
      minValue: NUMBER_LIMIT_TYPES.has(draft.type)
        ? toNullableNumber(draft.minValue)
        : null,
      maxValue: NUMBER_LIMIT_TYPES.has(draft.type)
        ? toNullableNumber(draft.maxValue)
        : null,
      options: OPTION_FIELD_TYPES.has(draft.type)
        ? draft.options.map((option, index) => ({
            ...option,
            displayOrder: index,
          }))
        : [],
      checkboxMode: draft.type === "checkbox" && draft.options.length
        ? draft.checkboxMode
        : "single",
      defaultValue: draft.type === "checkbox"
        ? (draft.options.length
            ? (draft.checkboxMode === "multiple"
                ? (Array.isArray(draft.defaultValue) ? draft.defaultValue : [])
                : (draft.defaultValue || ""))
            : Boolean(draft.defaultValue))
        : draft.defaultValue,
      displayOrder:
        editingIndex === null ? draftFields.length : editingIndex,
    };

    const nextFields =
      editingIndex === null
        ? [...draftFields, nextField]
        : draftFields.map((field, index) =>
            index === editingIndex ? nextField : field
          );

    updateParent(nextFields);
    closeEditor();
  };

  const deleteField = (index) => {
    if (disabled) return;
    setDeleteIndex(index);
  };

  const confirmDeleteField = () => {
    if (disabled || deleteIndex === null) return;
    updateParent(draftFields.filter((_, fieldIndex) => fieldIndex !== deleteIndex));
    if (editingIndex === deleteIndex) closeEditor();
    setDeleteIndex(null);
  };

  const moveField = (index, direction) => {
    if (disabled) {
      return;
    }

    const targetIndex = index + direction;

    if (targetIndex < 0 || targetIndex >= draftFields.length) {
      return;
    }

    const nextFields = [...draftFields];
    [nextFields[index], nextFields[targetIndex]] = [
      nextFields[targetIndex],
      nextFields[index],
    ];

    updateParent(nextFields);
  };

  const toggleFieldProperty = (index, property) => {
    if (disabled) {
      return;
    }

    updateParent(
      draftFields.map((field, fieldIndex) =>
        fieldIndex === index
          ? { ...field, [property]: !field[property] }
          : field
      )
    );
  };

  const selectedType = FIELD_TYPES.find(
    (fieldType) => fieldType.value === draft.type
  );

  return (
    <section
      className={["dynamic-field-editor", className].filter(Boolean).join(" ")}
      aria-label="Dynamic field editor"
    >
      <div className="dynamic-field-editor__header">
        <div>
          <h3 className="dynamic-field-editor__title">Custom Fields</h3>
          <p className="dynamic-field-editor__subtitle">
            Is section ke items mein kaun-kaun se fields honge, yahan configure karein.
          </p>
        </div>

        <button
          type="button"
          className="dynamic-field-editor__primary-button"
          onClick={startAdd}
          disabled={disabled || draftFields.length >= maxFields}
        >
          <span aria-hidden="true">+</span> Add field
        </button>
      </div>

      <div className="dynamic-field-editor__summary" aria-live="polite">
        <span>{draftFields.length} / {maxFields} fields configured</span>
        <span>
          {draftFields.filter((field) => field.isActive).length} active
        </span>
      </div>

      {draftFields.length === 0 ? (
        <div className="dynamic-field-editor__empty">
          <div className="dynamic-field-editor__empty-icon" aria-hidden="true">
            +
          </div>
          <h4>Abhi koi custom field nahi hai</h4>
          <p>Items ke liye pehla field add karke shuru karein.</p>
          <button
            type="button"
            className="dynamic-field-editor__secondary-button"
            onClick={startAdd}
            disabled={disabled}
          >
            Create first field
          </button>
        </div>
      ) : (
        <div className="dynamic-field-editor__list">
          {draftFields.map((field, index) => {
            const typeLabel =
              FIELD_TYPES.find((type) => type.value === field.type)?.label ||
              field.type;

            return (
              <article
                className={[
                  "dynamic-field-editor__item",
                  !field.isActive ? "is-inactive" : "",
                  !field.isVisible ? "is-hidden" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                key={`${field.key || "field"}-${index}`}
              >
                <div className="dynamic-field-editor__item-main">
                  <span className="dynamic-field-editor__drag-handle" aria-hidden="true">
                    ⋮⋮
                  </span>

                  <div className="dynamic-field-editor__item-copy">
                    <div className="dynamic-field-editor__item-title-row">
                      <strong className="dynamic-field-editor__item-title">
                        {field.label || "Untitled field"}
                      </strong>
                      {field.isRequired ? (
                        <span className="dynamic-field-editor__tag required">Required</span>
                      ) : null}
                      {!field.isActive ? (
                        <span className="dynamic-field-editor__tag inactive">Inactive</span>
                      ) : null}
                      {!field.isVisible ? (
                        <span className="dynamic-field-editor__tag hidden">Hidden</span>
                      ) : null}
                    </div>
                    <span className="dynamic-field-editor__item-meta">
                      {typeLabel} · <code>{field.key || "no_key"}</code>
                    </span>
                    {field.helpText ? (
                      <span className="dynamic-field-editor__item-help">
                        {field.helpText}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="dynamic-field-editor__item-actions">
                  <button
                    type="button"
                    className="dynamic-field-editor__icon-button"
                    onClick={() => moveField(index, -1)}
                    disabled={disabled || index === 0}
                    aria-label={`Move ${field.label} up`}
                    title="Move up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="dynamic-field-editor__icon-button"
                    onClick={() => moveField(index, 1)}
                    disabled={disabled || index === draftFields.length - 1}
                    aria-label={`Move ${field.label} down`}
                    title="Move down"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="dynamic-field-editor__icon-button"
                    onClick={() => toggleFieldProperty(index, "isVisible")}
                    disabled={disabled}
                    aria-label={field.isVisible ? "Hide field" : "Show field"}
                    title={field.isVisible ? "Hide field" : "Show field"}
                  >
                    {field.isVisible ? "◉" : "○"}
                  </button>
                  <button
                    type="button"
                    className="dynamic-field-editor__icon-button"
                    onClick={() => toggleFieldProperty(index, "isActive")}
                    disabled={disabled}
                    aria-label={field.isActive ? "Deactivate field" : "Activate field"}
                    title={field.isActive ? "Deactivate" : "Activate"}
                  >
                    {field.isActive ? "✓" : "Ⅱ"}
                  </button>
                  <button
                    type="button"
                    className="dynamic-field-editor__text-button"
                    onClick={() => startEdit(index)}
                    disabled={disabled}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="dynamic-field-editor__danger-button"
                    onClick={() => deleteField(index)}
                    disabled={disabled}
                  >
                    Delete
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {deleteIndex !== null ? (
        <div className="dynamic-field-editor__delete-confirm" role="alertdialog" aria-modal="true" aria-labelledby="dynamic-field-delete-title">
          <div className="dynamic-field-editor__delete-confirm-card">
            <h4 id="dynamic-field-delete-title">Delete this field?</h4>
            <p>
              "{draftFields[deleteIndex]?.label || draftFields[deleteIndex]?.key}" field definition delete ho jayegi.
              Section save karne par ye change persist hoga.
            </p>
            <div className="dynamic-field-editor__delete-confirm-actions">
              <button type="button" className="dynamic-field-editor__secondary-button" onClick={() => setDeleteIndex(null)} disabled={disabled}>Cancel</button>
              <button type="button" className="dynamic-field-editor__danger-button" onClick={confirmDeleteField} disabled={disabled}>Delete field</button>
            </div>
          </div>
        </div>
      ) : null}

      {isEditorOpen ? (
        <div className="dynamic-field-editor__form-wrap">
          <div
            className="dynamic-field-editor__form"
            role="group"
            aria-label={editingIndex === null ? "Add custom field" : "Edit custom field"}
            onKeyDown={(event) => {
              // This editor is rendered inside the parent Section form. A nested
              // HTML form causes browser-dependent submission and can save/close
              // the entire section when the field is added. Handle Enter here.
              if (
                event.key === "Enter" &&
                event.target.tagName !== "TEXTAREA" &&
                event.target.tagName !== "BUTTON"
              ) {
                event.preventDefault();
                event.stopPropagation();
                saveDraft(event);
              }
            }}
          >
            <div className="dynamic-field-editor__form-header">
              <div>
                <h4>{editingIndex === null ? "Add new field" : "Edit field"}</h4>
                <p>Field details aur validation configure karein.</p>
              </div>
              <button
                type="button"
                className="dynamic-field-editor__close-button"
                onClick={closeEditor}
                aria-label="Close field editor"
              >
                ×
              </button>
            </div>

            <div className="dynamic-field-editor__form-grid">
              <label className="dynamic-field-editor__control">
                <span>Field label <b>*</b></span>
                <input
                  type="text"
                  value={draft.label}
                  onChange={(event) => updateDraft("label", event.target.value)}
                  maxLength={80}
                  placeholder="e.g. Course Name"
                  required
                  disabled={disabled}
                />
              </label>

              <label className="dynamic-field-editor__control">
                <span>Field key <b>*</b></span>
                <input
                  type="text"
                  value={draft.key}
                  onChange={(event) =>
                    updateDraft("key", makeFieldKey(event.target.value))
                  }
                  maxLength={50}
                  placeholder="course_name"
                  required
                  disabled={disabled}
                />
                <small>Unique key; lowercase letters, numbers and underscore.</small>
              </label>

              <label className="dynamic-field-editor__control">
                <span>Field type <b>*</b></span>
                <select
                  value={draft.type}
                  onChange={(event) => updateDraft("type", event.target.value)}
                  disabled={disabled}
                >
                  {FIELD_TYPES.map((type) => (
                    <option value={type.value} key={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
                <small>{selectedType?.description}</small>
              </label>

              <label className="dynamic-field-editor__control">
                <span>Placeholder</span>
                <input
                  type="text"
                  value={draft.placeholder}
                  onChange={(event) => updateDraft("placeholder", event.target.value)}
                  maxLength={120}
                  placeholder="Optional input hint"
                  disabled={disabled}
                />
              </label>

              <label className="dynamic-field-editor__control dynamic-field-editor__control--full">
                <span>Help text</span>
                <textarea
                  value={draft.helpText}
                  onChange={(event) => updateDraft("helpText", event.target.value)}
                  rows={2}
                  maxLength={300}
                  placeholder="Explain what the Admin should enter in this field."
                  disabled={disabled}
                />
              </label>

              {!MEDIA_FIELD_TYPES.has(draft.type) &&
              !LINK_FIELD_TYPES.has(draft.type) &&
              draft.type !== "checkbox" ? (
                <label className="dynamic-field-editor__control">
                  <span>Default value</span>
                  <input
                    type={draft.type === "number" ? "number" : draft.type === "date" ? "date" : "text"}
                    value={draft.defaultValue ?? ""}
                    onChange={(event) =>
                      updateDraft(
                        "defaultValue",
                        draft.type === "number"
                          ? toNullableNumber(event.target.value)
                          : event.target.value
                      )
                    }
                    disabled={disabled}
                  />
                </label>
              ) : null}

              {TEXT_LIMIT_TYPES.has(draft.type) ? (
                <>
                  <label className="dynamic-field-editor__control">
                    <span>Minimum length</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={draft.minLength ?? ""}
                      onChange={(event) =>
                        updateDraft("minLength", toNullableNumber(event.target.value))
                      }
                      disabled={disabled}
                    />
                  </label>
                  <label className="dynamic-field-editor__control">
                    <span>Maximum length</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={draft.maxLength ?? ""}
                      onChange={(event) =>
                        updateDraft("maxLength", toNullableNumber(event.target.value))
                      }
                      disabled={disabled}
                    />
                  </label>
                </>
              ) : null}

              {NUMBER_LIMIT_TYPES.has(draft.type) ? (
                <>
                  <label className="dynamic-field-editor__control">
                    <span>Minimum value</span>
                    <input
                      type="number"
                      value={draft.minValue ?? ""}
                      onChange={(event) =>
                        updateDraft("minValue", toNullableNumber(event.target.value))
                      }
                      disabled={disabled}
                    />
                  </label>
                  <label className="dynamic-field-editor__control">
                    <span>Maximum value</span>
                    <input
                      type="number"
                      value={draft.maxValue ?? ""}
                      onChange={(event) =>
                        updateDraft("maxValue", toNullableNumber(event.target.value))
                      }
                      disabled={disabled}
                    />
                  </label>
                </>
              ) : null}
            </div>

            {OPTION_FIELD_TYPES.has(draft.type) ? (
              <div className="dynamic-field-editor__options">
                <div className="dynamic-field-editor__options-heading">
                  <strong>{draft.type === "checkbox" ? "Checkbox options" : "Select options"}</strong>
                  <span>{draft.options.length} added</span>
                </div>

                <div className="dynamic-field-editor__option-add">
                  <input
                    type="text"
                    value={optionLabel}
                    onChange={(event) => setOptionLabel(event.target.value)}
                    placeholder="Option label"
                    disabled={disabled}
                  />
                  <input
                    type="text"
                    value={optionValue}
                    onChange={(event) => setOptionValue(event.target.value)}
                    placeholder="Stored value (optional)"
                    disabled={disabled}
                  />
                  <button
                    type="button"
                    className="dynamic-field-editor__secondary-button"
                    onClick={addOption}
                    disabled={disabled}
                  >
                    {optionEditingIndex === null ? "Add option" : "Update option"}
                  </button>
                </div>

                {draft.options.length > 0 ? (
                  <ul className="dynamic-field-editor__option-list">
                    {draft.options.map((option, index) => (
                      <li key={`${option.value}-${index}`}>
                        <span>
                          <strong>{option.label}</strong>
                          <code>{option.value}</code>
                        </span>
                        <button
                          type="button"
                          onClick={() => editOption(index)}
                          disabled={disabled}
                          aria-label={`Edit ${option.label}`}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => removeOption(index)}
                          disabled={disabled}
                          aria-label={`Remove ${option.label}`}
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="dynamic-field-editor__hint">
                    Select field ke liye options add karein. Configurable checkbox mein bhi options optional hain.
                  </p>
                )}
              </div>
            ) : null}

            {draft.type === "checkbox" ? (
              <div className="dynamic-field-editor__checkbox-settings">
                <label className="dynamic-field-editor__control">
                  <span>Checkbox behaviour</span>
                  <select
                    value={draft.checkboxMode || "single"}
                    onChange={(event) => updateDraft("checkboxMode", event.target.value)}
                    disabled={disabled || draft.options.length === 0}
                  >
                    <option value="single">Single selection</option>
                    <option value="multiple">Multiple selections</option>
                  </select>
                  <small>
                    {draft.options.length
                      ? "Options configured hain; Admin ek ya multiple values choose kar sakta hai."
                      : "Options add nahi karne par ye simple true / false checkbox rahega."}
                  </small>
                </label>
                {draft.options.length > 0 ? (
                  <label className="dynamic-field-editor__control">
                    <span>Default selection</span>
                    {draft.checkboxMode === "multiple" ? (
                      <span className="dynamic-field-editor__default-options">
                        {draft.options.map((option) => (
                          <label key={option.value}>
                            <input
                              type="checkbox"
                              checked={Array.isArray(draft.defaultValue) &&
                                draft.defaultValue.map(String).includes(option.value)}
                              onChange={(event) => {
                                const current = Array.isArray(draft.defaultValue)
                                  ? draft.defaultValue.map(String)
                                  : [];
                                updateDraft("defaultValue", event.target.checked
                                  ? [...current, option.value]
                                  : current.filter((value) => value !== option.value));
                              }}
                              disabled={disabled}
                            />
                            {option.label}
                          </label>
                        ))}
                      </span>
                    ) : (
                      <select
                        value={typeof draft.defaultValue === "string" ? draft.defaultValue : ""}
                        onChange={(event) => updateDraft("defaultValue", event.target.value)}
                        disabled={disabled}
                      >
                        <option value="">No default</option>
                        {draft.options.map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                    )}
                  </label>
                ) : (
                  <label className="dynamic-field-editor__control dynamic-field-editor__boolean-default">
                    <span>Default value</span>
                    <select
                      value={String(Boolean(draft.defaultValue))}
                      onChange={(event) => updateDraft("defaultValue", event.target.value === "true")}
                      disabled={disabled}
                    >
                      <option value="false">Unchecked</option>
                      <option value="true">Checked</option>
                    </select>
                  </label>
                )}
              </div>
            ) : null}

            <div className="dynamic-field-editor__toggles">
              <label>
                <input
                  type="checkbox"
                  checked={Boolean(draft.isRequired)}
                  onChange={(event) => updateDraft("isRequired", event.target.checked)}
                  disabled={disabled}
                />
                Required field
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={Boolean(draft.isVisible)}
                  onChange={(event) => updateDraft("isVisible", event.target.checked)}
                  disabled={disabled}
                />
                Visible on public item
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={Boolean(draft.isActive)}
                  onChange={(event) => updateDraft("isActive", event.target.checked)}
                  disabled={disabled}
                />
                Active
              </label>
            </div>

            {formError ? (
              <p className="dynamic-field-editor__form-error" role="alert">
                {formError}
              </p>
            ) : null}

            <div className="dynamic-field-editor__form-actions">
              <button
                type="button"
                className="dynamic-field-editor__secondary-button"
                onClick={closeEditor}
                disabled={disabled}
              >
                Cancel
              </button>
              <button
                type="button"
                className="dynamic-field-editor__primary-button"
                onClick={saveDraft}
                disabled={disabled}
              >
                {editingIndex === null ? "Add field" : "Save changes"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
};

export default DynamicFieldEditor;
