import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import DynamicFieldEditor from "../components/DynamicFieldEditor";
import DynamicTimeline from "../components/DynamicTimeline";
import "./AdminDynamicSections.css";

/*
|--------------------------------------------------------------------------
| Dynamic Sections - Admin Workspace
|--------------------------------------------------------------------------
|
| API base:
|   GET    /api/admin/dynamic-sections
|   POST   /api/admin/dynamic-sections
|   GET    /api/admin/dynamic-sections/:sectionId
|   PATCH  /api/admin/dynamic-sections/:sectionId
|   PATCH  /api/admin/dynamic-sections/:sectionId/status
|   DELETE /api/admin/dynamic-sections/:sectionId
|   PATCH  /api/admin/dynamic-sections/reorder
|
|   GET    /api/admin/dynamic-sections/:sectionId/items
|   POST   /api/admin/dynamic-sections/:sectionId/items
|   GET    /api/admin/dynamic-sections/items/:itemId
|   PATCH  /api/admin/dynamic-sections/items/:itemId
|   PATCH  /api/admin/dynamic-sections/items/:itemId/status
|   DELETE /api/admin/dynamic-sections/items/:itemId
|   PATCH  /api/admin/dynamic-sections/:sectionId/items/reorder
|
|   POST   /api/admin/dynamic-sections/items/:itemId/images
|   POST   /api/admin/dynamic-sections/items/:itemId/images/bulk
|   DELETE /api/admin/dynamic-sections/items/:itemId/images
|
| Authentication:
|   Uses same-origin/session cookies (credentials: include).
|   If the project uses a different API base, set VITE_API_URL.
|
| Public placement:
|   This admin page manages content and public visibility. The existing
|   backend schema does not currently define a page-slot/placement property.
|   Public frontend should later render the public API sections in a dedicated
|   Dynamic Sections outlet, between explicitly chosen page regions. Do not
|   inject arbitrary HTML or overwrite existing static sections.
|--------------------------------------------------------------------------
*/

const API_BASE = String(
  import.meta.env.VITE_API_BASE_URL ||
    import.meta.env.VITE_API_URL ||
    "http://localhost:5000"
).replace(/\/+$/, "");

const API_ROOT = `${API_BASE}/api/admin/dynamic-sections`;

const FIELD_TYPES = {
  text: "Short text",
  textarea: "Long text",
  url: "URL",
  number: "Number",
  date: "Date",
  select: "Select",
  checkbox: "Checkbox",
  "single-link": "Single link",
  "multiple-links": "Multiple links",
  "single-image": "Single image",
  "multiple-images": "Multiple images",
};

const EMPTY_SECTION = {
  title: "",
  slug: "",
  subtitle: "",
  description: "",
  fields: [],
  isVisible: false,
  isFeatured: false,
  displayOrder: 0,
  isActive: true,
};

const EMPTY_TIMELINE = {
  enabled: false,
  startDate: "",
  endDate: "",
  status: "not-started",
  progressPercentage: 0,
  isOngoing: false,
  startLabel: "Planned",
  endLabel: "Completed",
  description: "",
};

const EMPTY_ITEM = {
  title: "",
  subtitle: "",
  description: "",
  values: {},
  links: [],
  media: [],
  timeline: { ...EMPTY_TIMELINE },
  isVisible: false,
  isActive: true,
  isFeatured: false,
  displayOrder: 0,
};

const getId = (record) => String(record?._id || record?.id || "");

const getErrorMessage = (error, fallback) =>
  error?.message || fallback || "Something went wrong.";

const unwrapData = (payload) => payload?.data?.data || payload?.data || payload;

const request = async (path, options = {}) => {
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;
  const hasBody = options.body !== undefined && options.body !== null;

  const headers = {
    Accept: "application/json",
    ...(hasBody && !isFormData
      ? { "Content-Type": "application/json" }
      : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_ROOT}${path}`, {
    ...options,
    credentials: "include",
    headers,
  });

  const contentType = response.headers.get("content-type") || "";
  let payload = null;

  if (response.status !== 204) {
    if (contentType.toLowerCase().includes("application/json")) {
      try {
        payload = await response.json();
      } catch {
        throw new Error("The server returned an invalid JSON response.");
      }
    } else {
      const message = await response.text();
      payload = message ? { message } : {};
    }
  }

  if (!response.ok || payload?.success === false) {
    const validationErrors = Array.isArray(payload?.errors)
      ? payload.errors
          .map((entry) =>
            typeof entry === "string"
              ? entry
              : entry?.message || entry?.msg || entry?.field
          )
          .filter(Boolean)
          .join(" · ")
      : "";

    throw new Error(
      payload?.message ||
        payload?.error?.message ||
        (typeof payload?.error === "string" ? payload.error : "") ||
        validationErrors ||
        `Request failed (${response.status}).`
    );
  }

  return unwrapData(payload || {});
};

const jsonRequest = (method, body) => ({
  method,
  body: JSON.stringify(body),
});

const slugify = (value) =>
  String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);

const safeArray = (value) => (Array.isArray(value) ? value : []);

const normalizeSection = (section) => ({
  ...EMPTY_SECTION,
  ...(section || {}),
  fields: safeArray(section?.fields),
});

const normalizeItemValues = (values) => {
  // The backend stores values as [{ fieldKey, value }]. Keep the
  // form state as a keyed object so controlled inputs stay simple.
  if (Array.isArray(values)) {
    return values.reduce((result, entry) => {
      if (entry?.fieldKey) result[entry.fieldKey] = entry.value;
      return result;
    }, {});
  }

  // Backward compatibility for any older object-shaped API response.
  if (values && typeof values === "object") return values;

  return {};
};

const normalizeTimeline = (timeline = {}) => {
  const legacyTimeline = { ...EMPTY_TIMELINE, ...(timeline || {}) };
  const inferredStatus =
    legacyTimeline.status ||
    (legacyTimeline.isOngoing
      ? "present"
      : legacyTimeline.endDate
        ? "completed"
        : "not-started");

  const isActive = ["in-progress", "present"].includes(inferredStatus);

  return {
    ...legacyTimeline,
    status: inferredStatus,
    isOngoing: isActive,
    progressPercentage:
      legacyTimeline.progressPercentage === null ||
      legacyTimeline.progressPercentage === undefined
        ? (inferredStatus === "completed" ? 100 : inferredStatus === "not-started" ? 0 : "")
        : legacyTimeline.progressPercentage,
  };
};

const normalizeItem = (item) => ({
  ...EMPTY_ITEM,
  ...(item || {}),
  values: normalizeItemValues(item?.values),
  links: safeArray(item?.links),
  media: safeArray(item?.media),
  timeline: normalizeTimeline(item?.timeline),
});

const formatDate = (value) => {
  if (!value) return "";

  // Date fields are calendar dates, not timestamps. Parse YYYY-MM-DD
  // directly so the browser timezone cannot shift the displayed day.
  const dateOnly = String(value).match(/^(\\d{4})-(\\d{2})-(\\d{2})/);
  const date = dateOnly
    ? new Date(Date.UTC(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3])))
    : new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
};

const toDateInputValue = (value) => {
  if (!value) return "";

  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return date.toISOString().slice(0, 10);
};

const getFieldValue = (item, field) => {
  const value = item?.values?.[field.key];
  if (value !== undefined && value !== null) return value;

  if (field.type === "single-link") {
    return item?.links?.find((link) => link.fieldKey === field.key) || null;
  }

  if (field.type === "multiple-links") {
    return item?.links?.filter((link) => link.fieldKey === field.key) || [];
  }

  if (field.type === "single-image") {
    return item?.media?.find((media) => media.fieldKey === field.key) || null;
  }

  if (field.type === "multiple-images") {
    return item?.media?.filter((media) => media.fieldKey === field.key) || [];
  }

  return "";
};

const DynamicSectionsAdmin = () => {
  const [sections, setSections] = useState([]);
  const [selectedSectionId, setSelectedSectionId] = useState("");
  const [items, setItems] = useState([]);
  const [sectionDraft, setSectionDraft] = useState(EMPTY_SECTION);
  const [itemDraft, setItemDraft] = useState(EMPTY_ITEM);
  const [sectionModalOpen, setSectionModalOpen] = useState(false);
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingSectionId, setEditingSectionId] = useState("");
  const [editingItemId, setEditingItemId] = useState("");
  const [loadingSections, setLoadingSections] = useState(true);
  const [loadingItems, setLoadingItems] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState("");
  const [pageError, setPageError] = useState("");
  const [pageNotice, setPageNotice] = useState("");
  const [itemSearch, setItemSearch] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const confirmResolver = useRef(null);

  const sectionsRequestId = useRef(0);
  const itemsRequestId = useRef(0);
  const noticeTimeoutId = useRef(null);
  const errorTimeoutId = useRef(null);

  const selectedSection = useMemo(
    () => sections.find((section) => getId(section) === selectedSectionId) || null,
    [sections, selectedSectionId]
  );

  const activeFields = useMemo(
    () =>
      safeArray(selectedSection?.fields)
        .filter((field) => field.isActive !== false)
        .sort((a, b) => Number(a.displayOrder || 0) - Number(b.displayOrder || 0)),
    [selectedSection]
  );

  const filteredItems = useMemo(() => {
    const query = itemSearch.trim().toLowerCase();
    if (!query) return items;

    return items.filter((item) => {
      const searchable = [
        item.title,
        item.subtitle,
        item.description,
        ...Object.values(item.values || {}).map((value) =>
          typeof value === "object" ? JSON.stringify(value) : String(value)
        ),
      ]
        .join(" ")
        .toLowerCase();

      return searchable.includes(query);
    });
  }, [items, itemSearch]);

  const loadSections = useCallback(async (preferredId = "") => {
    const requestId = ++sectionsRequestId.current;
    setLoadingSections(true);
    setPageError("");

    try {
      const data = await request("");
      if (requestId !== sectionsRequestId.current) return;

      const nextSections = safeArray(data?.sections).map(normalizeSection);
      setSections(nextSections);

      setSelectedSectionId((currentId) => {
        if (
          preferredId &&
          nextSections.some((section) => getId(section) === preferredId)
        ) {
          return preferredId;
        }

        if (nextSections.some((section) => getId(section) === currentId)) {
          return currentId;
        }

        return getId(nextSections[0]);
      });
    } catch (error) {
      if (requestId === sectionsRequestId.current) {
        setPageError(getErrorMessage(error, "Unable to load dynamic sections."));
      }
    } finally {
      if (requestId === sectionsRequestId.current) {
        setLoadingSections(false);
      }
    }
  }, []);

  const loadItems = useCallback(async (sectionId) => {
    const requestId = ++itemsRequestId.current;

    if (!sectionId) {
      setItems([]);
      setLoadingItems(false);
      return;
    }

    setLoadingItems(true);
    setPageError("");

    try {
      const data = await request(`/${encodeURIComponent(sectionId)}/items`);
      if (requestId !== itemsRequestId.current) return;
      setItems(safeArray(data?.items).map(normalizeItem));
    } catch (error) {
      if (requestId === itemsRequestId.current) {
        setItems([]);
        setPageError(getErrorMessage(error, "Unable to load section items."));
      }
    } finally {
      if (requestId === itemsRequestId.current) {
        setLoadingItems(false);
      }
    }
  }, []);

  useEffect(() => {
    loadSections();
  }, [loadSections]);

  useEffect(() => {
    if (selectedSectionId) {
      loadItems(selectedSectionId);
    } else {
      setItems([]);
    }
  }, [selectedSectionId, loadItems]);

  const notify = (message) => {
    setPageError("");
    setPageNotice(message);

    if (noticeTimeoutId.current) {
      window.clearTimeout(noticeTimeoutId.current);
    }

    noticeTimeoutId.current = window.setTimeout(() => {
      setPageNotice("");
      noticeTimeoutId.current = null;
    }, 4000);
  };

  useEffect(() => {
    if (errorTimeoutId.current) {
      window.clearTimeout(errorTimeoutId.current);
      errorTimeoutId.current = null;
    }

    if (!pageError) return undefined;

    setPageNotice("");
    errorTimeoutId.current = window.setTimeout(() => {
      setPageError("");
      errorTimeoutId.current = null;
    }, 8000);

    return () => {
      if (errorTimeoutId.current) {
        window.clearTimeout(errorTimeoutId.current);
        errorTimeoutId.current = null;
      }
    };
  }, [pageError]);

  useEffect(
    () => () => {
      sectionsRequestId.current += 1;
      itemsRequestId.current += 1;

      if (noticeTimeoutId.current) {
        window.clearTimeout(noticeTimeoutId.current);
      }
      if (errorTimeoutId.current) {
        window.clearTimeout(errorTimeoutId.current);
      }
    },
    []
  );

  const askConfirmation = (title, message, confirmLabel = "Delete") =>
    new Promise((resolve) => {
      confirmResolver.current = resolve;
      setConfirmDialog({ title, message, confirmLabel });
    });

  const resolveConfirmation = (confirmed) => {
    if (confirmResolver.current) {
      confirmResolver.current(confirmed);
      confirmResolver.current = null;
    }
    setConfirmDialog(null);
  };

  const openCreateSection = () => {
    setEditingSectionId("");
    setSectionDraft({
      ...EMPTY_SECTION,
      fields: [],
      displayOrder: sections.length,
    });
    setSectionModalOpen(true);
  };

  const openEditSection = async (section) => {
    const sectionId = getId(section);
    if (!sectionId) {
      setPageError("Unable to identify the selected section.");
      return;
    }
    setPageError("");

    try {
      const data = await request(`/${encodeURIComponent(sectionId)}`);
      const latest = normalizeSection(data?.section || section);
      setEditingSectionId(sectionId);
      setSectionDraft(latest);
      setSectionModalOpen(true);
    } catch (error) {
      setPageError(getErrorMessage(error, "Unable to open section editor."));
    }
  };

  const saveSection = async (event) => {
    event.preventDefault();
    if (saving) return;

    const title = sectionDraft.title.trim();
    if (!title) {
      setPageError("Section title is required.");
      return;
    }

    const payload = {
      title,
      slug: slugify(sectionDraft.slug || title),
      subtitle: sectionDraft.subtitle.trim(),
      description: sectionDraft.description.trim(),
      fields: safeArray(sectionDraft.fields),
      isVisible: Boolean(sectionDraft.isVisible),
      isFeatured: Boolean(sectionDraft.isFeatured),
      displayOrder: Number(sectionDraft.displayOrder || 0),
      isActive: Boolean(sectionDraft.isActive),
    };

    setSaving(true);
    setPageError("");

    try {
      const data = editingSectionId
        ? await request(`/${encodeURIComponent(editingSectionId)}`, jsonRequest("PATCH", payload))
        : await request("", jsonRequest("POST", payload));

      const savedSection = normalizeSection(data?.section);
      setSectionModalOpen(false);
      setSectionDraft(EMPTY_SECTION);
      notify(editingSectionId ? "Section updated." : "Section created.");
      await loadSections(getId(savedSection));
    } catch (error) {
      setPageError(getErrorMessage(error, "Unable to save section."));
    } finally {
      setSaving(false);
    }
  };

  const deleteSection = async (section) => {
    const sectionId = getId(section);
    if (!sectionId) return;
    const confirmed = await askConfirmation(
      "Delete section?",
      `Delete "${section.title}" and all its items? This action cannot be undone.`,
      "Delete section"
    );
    if (!confirmed) return;

    setPageError("");
    try {
      await request(`/${encodeURIComponent(sectionId)}`, { method: "DELETE" });
      notify("Section and its items deleted.");
      await loadSections(selectedSectionId === sectionId ? "" : selectedSectionId);
    } catch (error) {
      setPageError(getErrorMessage(error, "Unable to delete section."));
    }
  };

  const toggleSectionStatus = async (section, property) => {
    const sectionId = getId(section);
    const nextValue = !section[property];

    try {
      const data = await request(
        `/${encodeURIComponent(sectionId)}/status`,
        jsonRequest("PATCH", { [property]: nextValue })
      );

      const updated = normalizeSection(data?.section);
      setSections((current) =>
        current.map((entry) => (getId(entry) === sectionId ? updated : entry))
      );
      notify(property === "isVisible"
        ? `Section ${nextValue ? "made public" : "hidden"}.`
        : `Section ${nextValue ? "activated" : "deactivated"}.`);
    } catch (error) {
      setPageError(getErrorMessage(error, "Unable to update section status."));
    }
  };

  const moveSection = async (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= sections.length) return;

    const next = [...sections];
    [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
    setSections(next);

    try {
      const data = await request(
        "/reorder",
        jsonRequest("PATCH", { orderedIds: next.map(getId) })
      );
      if (Array.isArray(data?.sections)) setSections(data.sections.map(normalizeSection));
    } catch (error) {
      setPageError(getErrorMessage(error, "Unable to reorder sections."));
      await loadSections(selectedSectionId);
    }
  };

  const openCreateItem = () => {
    if (!selectedSection) return;

    const values = {};
    activeFields.forEach((field) => {
      if (field.type === "checkbox") {
        values[field.key] = safeArray(field.options).length
          ? (field.checkboxMode === "multiple"
              ? safeArray(field.defaultValue)
              : String(field.defaultValue ?? ""))
          : Boolean(field.defaultValue);
      } else if (
        !["single-link", "multiple-links", "single-image", "multiple-images"].includes(field.type)
      ) {
        values[field.key] = field.defaultValue ?? "";
      }
    });

    setEditingItemId("");
    setItemDraft({
      ...EMPTY_ITEM,
      values,
      displayOrder: items.length,
      timeline: { ...EMPTY_TIMELINE },
    });
    setItemModalOpen(true);
  };

  const openEditItem = async (item) => {
    const itemId = getId(item);
    if (!itemId) {
      setPageError("Unable to identify the selected item.");
      return;
    }
    setPageError("");

    try {
      const data = await request(`/items/${encodeURIComponent(itemId)}`);
      setEditingItemId(itemId);
      setItemDraft(normalizeItem(data?.item || item));
      setItemModalOpen(true);
    } catch (error) {
      setPageError(getErrorMessage(error, "Unable to open item editor."));
    }
  };

  const saveItem = async (event) => {
    event.preventDefault();
    if (!selectedSection || saving) return;

    const requiredMissing = activeFields.find((field) => {
      if (!field.isRequired) return false;

      if (field.type === "single-link" || field.type === "multiple-links") {
        return !safeArray(itemDraft.links).some(
          (link) => link.fieldKey === field.key && String(link.url || "").trim()
        );
      }

      if (field.type === "single-image" || field.type === "multiple-images") {
        // New items must be saved once before the image-upload endpoint can
        // associate Cloudinary assets with an item ID.
        if (!editingItemId) return false;

        return !safeArray(itemDraft.media).some(
          (media) => media.fieldKey === field.key && media.publicId
        );
      }

      const value = itemDraft.values?.[field.key];
      return value === undefined || value === null || String(value).trim() === "";
    });

    if (requiredMissing) {
      setPageError(`${requiredMissing.label} is required.`);
      return;
    }

    const invalidUrlField = activeFields.find((field) => {
      if (field.type !== "url") return false;
      const value = String(itemDraft.values?.[field.key] || "").trim();
      if (!value) return false;

      try {
        const parsed = new URL(value);
        return !["http:", "https:"].includes(parsed.protocol) || !parsed.hostname;
      } catch {
        return true;
      }
    });

    if (invalidUrlField) {
      setPageError(`${invalidUrlField.label} must be a valid HTTP or HTTPS URL.`);
      return;
    }

    const timelineStatus = itemDraft.timeline?.status || "not-started";
    const timelineIsActive = ["in-progress", "present"].includes(timelineStatus);
    const timelineIsTerminal = ["completed", "discontinued"].includes(timelineStatus);
    const timeline = itemDraft.timeline?.enabled
      ? {
          ...itemDraft.timeline,
          status: timelineStatus,
          isOngoing: timelineIsActive,
          progressPercentage:
            timelineStatus === "completed"
              ? 100
              : timelineStatus === "not-started"
                ? 0
                : itemDraft.timeline.progressPercentage === ""
                  ? null
                  : itemDraft.timeline.progressPercentage === null ||
                      itemDraft.timeline.progressPercentage === undefined
                    ? null
                    : Number(itemDraft.timeline.progressPercentage),
          endDate: timelineIsActive || timelineStatus === "not-started"
            ? ""
            : itemDraft.timeline.endDate,
        }
      : { enabled: false };

    if (timeline.enabled) {
      if (!timeline.startDate) {
        setPageError("Timeline start date is required.");
        return;
      }

      if (timelineIsTerminal && !timeline.endDate) {
        setPageError("End date is required for Completed or Discontinued status.");
        return;
      }

      if (
        timeline.endDate &&
        timeline.endDate < timeline.startDate
      ) {
        setPageError("Timeline end date cannot be earlier than its start date.");
        return;
      }

      if (
        timeline.progressPercentage !== null &&
        (!Number.isFinite(Number(timeline.progressPercentage)) ||
          Number(timeline.progressPercentage) < 0 ||
          Number(timeline.progressPercentage) > 100)
      ) {
        setPageError("Timeline progress must be between 0 and 100.");
        return;
      }
    }

    const payload = {
      title: itemDraft.title.trim(),
      subtitle: itemDraft.subtitle.trim(),
      description: itemDraft.description.trim(),
      // Backend contract: [{ fieldKey, value }], not a plain object.
      values: activeFields.map((field) => ({
        fieldKey: field.key,
        value:
          itemDraft.values?.[field.key] !== undefined
            ? itemDraft.values[field.key]
            : field.defaultValue ?? null,
      })),
      links: safeArray(itemDraft.links),
      media: safeArray(itemDraft.media),
      timeline,
      isVisible: Boolean(itemDraft.isVisible),
      isActive: Boolean(itemDraft.isActive),
      isFeatured: Boolean(itemDraft.isFeatured),
      displayOrder: Number(itemDraft.displayOrder || 0),
    };

    setSaving(true);
    setPageError("");
    setPageNotice("");

    try {
      const isCreatingItem = !editingItemId;
      const data = isCreatingItem
        ? await request(
            `/${encodeURIComponent(selectedSectionId)}/items`,
            jsonRequest("POST", payload)
          )
        : await request(
            `/items/${encodeURIComponent(editingItemId)}`,
            jsonRequest("PATCH", payload)
          );

      const savedItem = normalizeItem(data?.item);
      const savedItemId = getId(savedItem);

      if (!savedItemId) {
        throw new Error(
          "Item save response mein item ID nahi mili. Backend response verify karein."
        );
      }

      if (isCreatingItem) {
        // Keep the editor open after the first save. The newly-created item
        // now has an ID, so its image fields can upload to Cloudinary.
        setEditingItemId(savedItemId);
        setItemDraft(savedItem);
        notify("Item created. Ab aap isi form mein images upload kar sakte hain.");
      } else {
        setItemModalOpen(false);
        setEditingItemId("");
        setItemDraft(EMPTY_ITEM);
        notify("Item updated.");
      }

      await loadItems(selectedSectionId);
      setItems((current) => {
        const exists = current.some((entry) => getId(entry) === savedItemId);
        return exists
          ? current.map((entry) =>
              getId(entry) === savedItemId ? savedItem : entry
            )
          : [...current, savedItem];
      });
    } catch (error) {
      setPageError(getErrorMessage(error, "Unable to save item."));
    } finally {
      setSaving(false);
    }
  };

  const deleteItem = async (item) => {
    const itemId = getId(item);
    if (!itemId) return;
    const confirmed = await askConfirmation(
      "Delete item?",
      `Delete "${item.title || "this item"}"? This action cannot be undone.`,
      "Delete item"
    );
    if (!confirmed) return;

    setPageError("");
    try {
      await request(`/items/${encodeURIComponent(itemId)}`, { method: "DELETE" });
      setItems((current) => current.filter((entry) => getId(entry) !== itemId));
      notify("Item deleted.");
    } catch (error) {
      setPageError(getErrorMessage(error, "Unable to delete item."));
    }
  };

  const toggleItemStatus = async (item, property) => {
    const itemId = getId(item);
    const nextValue = !item[property];

    try {
      const data = await request(
        `/items/${encodeURIComponent(itemId)}/status`,
        jsonRequest("PATCH", { [property]: nextValue })
      );
      const updated = normalizeItem(data?.item);
      setItems((current) =>
        current.map((entry) => (getId(entry) === itemId ? updated : entry))
      );
    } catch (error) {
      setPageError(getErrorMessage(error, "Unable to update item status."));
    }
  };

  const moveItem = async (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= items.length) return;

    const next = [...items];
    [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
    setItems(next);

    try {
      const data = await request(
        `/${encodeURIComponent(selectedSectionId)}/items/reorder`,
        jsonRequest("PATCH", { orderedIds: next.map(getId) })
      );
      if (Array.isArray(data?.items)) setItems(data.items.map(normalizeItem));
    } catch (error) {
      setPageError(getErrorMessage(error, "Unable to reorder items."));
      await loadItems(selectedSectionId);
    }
  };

  const updateItemValue = (key, value) => {
    setItemDraft((current) => ({
      ...current,
      values: { ...(current.values || {}), [key]: value },
    }));
  };

  const uploadImages = async (field, fileList) => {
    if (!editingItemId) {
      setPageError("Pehle item save karein, uske baad images upload karein.");
      return;
    }

    const files = Array.from(fileList || []);
    if (!files.length) return;

    const isMultiple = field.type === "multiple-images";
    const formData = new FormData();
    formData.append("fieldKey", field.key);
    files.forEach((file) => formData.append(isMultiple ? "images" : "image", file));

    setUploadingField(field.key);
    setPageError("");

    try {
      const path = isMultiple
        ? `/items/${encodeURIComponent(editingItemId)}/images/bulk`
        : `/items/${encodeURIComponent(editingItemId)}/images`;

      const data = await request(path, {
        method: "POST",
        body: formData,
      });

      const updated = normalizeItem(data?.item);
      setItemDraft(updated);
      await loadItems(selectedSectionId);
      notify("Image upload completed.");
    } catch (error) {
      setPageError(getErrorMessage(error, "Image upload failed."));
    } finally {
      setUploadingField("");
    }
  };

  const deleteImage = async (media) => {
    if (!editingItemId || !media?.publicId) return;
    const confirmed = await askConfirmation(
      "Delete image?",
      "This image will be permanently removed from this item.",
      "Delete image"
    );
    if (!confirmed) return;

    setPageError("");
    try {
      const data = await request(`/items/${encodeURIComponent(editingItemId)}/images`, {
        method: "DELETE",
        body: JSON.stringify({ publicId: media.publicId }),
      });
      setItemDraft(normalizeItem(data?.item));
      await loadItems(selectedSectionId);
      notify("Image deleted.");
    } catch (error) {
      setPageError(getErrorMessage(error, "Unable to delete image."));
    }
  };

  const publishPreviewedItem = async () => {
    const itemId = editingItemId || getId(itemDraft);
    if (!itemId) {
      setPageError("Preview publish karne se pehle item ko draft ke roop mein save karein.");
      return;
    }
    setSaving(true);
    setPageError("");
    try {
      const data = await request(
        `/items/${encodeURIComponent(itemId)}/status`,
        jsonRequest("PATCH", { isVisible: true, isActive: true })
      );
      const updated = normalizeItem(data?.item || { ...itemDraft, _id: itemId, isVisible: true, isActive: true });
      setItemDraft(updated);
      setItems((current) => current.map((entry) => getId(entry) === itemId ? updated : entry));
      setPreviewOpen(false);
      setItemModalOpen(false);
      notify("Item published. Public API mein ab visible hoga.");
      await loadItems(selectedSectionId);
    } catch (error) {
      setPageError(getErrorMessage(error, "Unable to publish item."));
    } finally {
      setSaving(false);
    }
  };

  const getPreviewValue = (field) => {
    if (field.type === "single-link") {
      return safeArray(itemDraft.links).find((entry) => entry.fieldKey === field.key) || null;
    }
    if (field.type === "multiple-links") {
      return safeArray(itemDraft.links).filter((entry) => entry.fieldKey === field.key);
    }
    if (field.type === "single-image") {
      return safeArray(itemDraft.media).find((entry) => entry.fieldKey === field.key) || null;
    }
    if (field.type === "multiple-images") {
      return safeArray(itemDraft.media).filter((entry) => entry.fieldKey === field.key);
    }
    return itemDraft.values?.[field.key];
  };

  const renderFieldInput = (field) => {
    const value = itemDraft.values?.[field.key] ?? "";
    const common = {
      id: `dynamic-item-${field.key}`,
      disabled: saving,
      required: Boolean(field.isRequired),
    };

    if (field.type === "textarea") {
      return (
        <textarea
          {...common}
          rows={4}
          placeholder={field.placeholder || ""}
          value={value}
          onChange={(event) => updateItemValue(field.key, event.target.value)}
          minLength={field.minLength ?? undefined}
          maxLength={field.maxLength ?? undefined}
        />
      );
    }

    if (field.type === "select") {
      return (
        <select
          {...common}
          value={value}
          onChange={(event) => updateItemValue(field.key, event.target.value)}
        >
          <option value="">Select {field.label}</option>
          {safeArray(field.options).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
    }

    if (field.type === "checkbox") {
      const options = safeArray(field.options);
      if (!options.length) {
        return (
          <label className="dynamic-admin__checkbox-control">
            <input
              type="checkbox"
              checked={Boolean(value)}
              onChange={(event) => updateItemValue(field.key, event.target.checked)}
              disabled={saving}
            />
            <span>{field.placeholder || field.label}</span>
          </label>
        );
      }

      const isMultiple = field.checkboxMode === "multiple";
      const selectedValues = isMultiple ? safeArray(value).map(String) : [];
      return (
        <div className="dynamic-admin__option-group" role={isMultiple ? "group" : "radiogroup"} aria-label={field.label}>
          {options.map((option) => {
            const optionValue = String(option.value);
            const checked = isMultiple
              ? selectedValues.includes(optionValue)
              : String(value ?? "") === optionValue;
            return (
              <label className="dynamic-admin__checkbox-control" key={optionValue}>
                <input
                  type={isMultiple ? "checkbox" : "radio"}
                  name={`dynamic-item-${field.key}`}
                  checked={checked}
                  disabled={saving}
                  onChange={(event) => {
                    if (isMultiple) {
                      const next = event.target.checked
                        ? [...selectedValues, optionValue]
                        : selectedValues.filter((entry) => entry !== optionValue);
                      updateItemValue(field.key, next);
                    } else {
                      updateItemValue(field.key, optionValue);
                    }
                  }}
                />
                <span>{option.label}</span>
              </label>
            );
          })}
        </div>
      );
    }

    if (field.type === "single-link" || field.type === "multiple-links") {
      return (
        <div className="dynamic-admin__link-note">
          {field.type === "single-link"
            ? "Single labelled link upload is managed in the item links editor."
            : "Multiple labelled links are managed in the item links editor."}
          <div className="dynamic-admin__link-editor">
            <input
              type="text"
              value={itemDraft.linkDrafts?.[field.key]?.label || ""}
              placeholder="Link label"
              aria-label={`${field.label} link label`}
              maxLength={100}
              disabled={saving}
              onChange={(event) => setItemDraft((current) => ({
                ...current,
                linkDrafts: {
                  ...(current.linkDrafts || {}),
                  [field.key]: {
                    ...(current.linkDrafts?.[field.key] || {}),
                    label: event.target.value,
                  },
                },
              }))}
            />
            <input
              type="url"
              value={itemDraft.linkDrafts?.[field.key]?.url || ""}
              placeholder="https://example.com"
              aria-label={`${field.label} URL`}
              disabled={saving}
              onChange={(event) => setItemDraft((current) => ({
                ...current,
                linkDrafts: {
                  ...(current.linkDrafts || {}),
                  [field.key]: {
                    ...(current.linkDrafts?.[field.key] || {}),
                    url: event.target.value,
                  },
                },
              }))}
            />
            <button
              type="button"
              className="dynamic-admin__small-button"
              disabled={saving}
              onClick={() => {
                const draft = itemDraft.linkDrafts?.[field.key] || {};
                const label = String(draft.label || "").trim();
                const url = String(draft.url || "").trim();
                if (!label || !url) {
                  setPageError("Link label aur valid URL dono required hain.");
                  return;
                }
                try {
                  const parsed = new URL(url);
                  if (!["http:", "https:"].includes(parsed.protocol)) throw new Error();
                } catch {
                  setPageError("Link URL valid HTTP/HTTPS URL hona chahiye.");
                  return;
                }
                setPageError("");
                setItemDraft((current) => {
                  const existing = safeArray(current.links);
                  const retained = field.type === "single-link"
                    ? existing.filter((entry) => entry.fieldKey !== field.key)
                    : existing;
                  return {
                    ...current,
                    links: [...retained, { fieldKey: field.key, label, url }],
                    linkDrafts: {
                      ...(current.linkDrafts || {}),
                      [field.key]: { label: "", url: "" },
                    },
                  };
                });
              }}
            >
              Add link
            </button>
          </div>
          {safeArray(itemDraft.links)
            .filter((link) => link.fieldKey === field.key)
            .map((link, index) => (
              <div className="dynamic-admin__link-row" key={`${link.url}-${index}`}>
                <a href={link.url} target="_blank" rel="noreferrer">{link.label || link.url}</a>
                <button
                  type="button"
                  onClick={() =>
                    setItemDraft((previous) => ({
                      ...previous,
                      links: previous.links.filter((entry) => entry !== link),
                    }))
                  }
                >
                  Remove
                </button>
              </div>
            ))}
        </div>
      );
    }

    if (MEDIA_FIELD_TYPES.has(field.type)) {
      const media = safeArray(itemDraft.media).filter((entry) => entry.fieldKey === field.key);
      return (
        <div className="dynamic-admin__media-editor">
          <label className="dynamic-admin__upload-button">
            {uploadingField === field.key
              ? "Uploading..."
              : field.type === "multiple-images"
                ? "Choose images"
                : "Choose image"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple={field.type === "multiple-images"}
              disabled={!editingItemId || saving || Boolean(uploadingField)}
              onChange={(event) => {
                uploadImages(field, event.target.files);
                event.target.value = "";
              }}
            />
          </label>
          {!editingItemId ? (
            <small>
              Pehle item ko ek baar save karein. Save ke baad isi form mein image upload,
              preview aur delete options enable ho jayenge.
            </small>
          ) : (
            <small>
              {field.type === "multiple-images"
                ? "Aap ek ya ek saath multiple images upload kar sakte hain."
                : "Ek image upload karein. Nayi image upload karne par single-image field replace ho sakta hai."}
            </small>
          )}
          <div className="dynamic-admin__media-grid">
            {media.map((entry) => (
              <div className="dynamic-admin__media-thumb" key={entry.publicId}>
                {entry.secureUrl ? (
                  <img src={entry.secureUrl} alt={entry.altText || field.label} />
                ) : (
                  <span className="dynamic-admin__media-missing">Image unavailable</span>
                )}
                <button type="button" onClick={() => deleteImage(entry)}>×</button>
              </div>
            ))}
          </div>
        </div>
      );
    }

    const inputType =
      field.type === "number" ? "number" :
      field.type === "date" ? "date" :
      field.type === "url" ? "url" : "text";

    return (
      <input
        {...common}
        type={inputType}
        placeholder={field.placeholder || ""}
        value={field.type === "date" ? toDateInputValue(value) : value}
        onChange={(event) =>
          updateItemValue(
            field.key,
            field.type === "number" && event.target.value !== ""
              ? Number(event.target.value)
              : event.target.value
          )
        }
        min={field.type === "number" ? field.minValue ?? undefined : undefined}
        max={field.type === "number" ? field.maxValue ?? undefined : undefined}
        minLength={field.minLength ?? undefined}
        maxLength={field.maxLength ?? undefined}
      />
    );
  };

  if (loadingSections) {
    return (
      <main className="dynamic-admin">
        <div className="dynamic-admin__loading">Loading Dynamic Sections...</div>
      </main>
    );
  }

  return (
    <main className="dynamic-admin">
      <header className="dynamic-admin__page-header">
        <div className="dynamic-admin__page-heading">
          <button
            type="button"
            className="dynamic-admin__back-button"
            onClick={() => {
              window.location.href = "/admin/dashboard";
            }}
            aria-label="Back to admin dashboard"
            title="Back to dashboard"
          >
            <span aria-hidden="true">←</span>
            <span>Back to dashboard</span>
          </button>
          <span className="dynamic-admin__eyebrow">Portfolio CMS</span>
          <h1>Dynamic Sections</h1>
          <p>Create reusable portfolio sections and manage their content without adding new page-specific code.</p>
        </div>
        <button type="button" className="dynamic-admin__primary" onClick={openCreateSection}>
          + Create section
        </button>
      </header>

      {pageError || pageNotice
        ? createPortal(
            <div className="dynamic-admin__toast-viewport" aria-live="polite" aria-atomic="true">
              {pageError ? (
                <div className="dynamic-admin__toast dynamic-admin__toast--error" role="alert">
                  <span className="dynamic-admin__toast-icon" aria-hidden="true">!</span>
                  <p>{pageError}</p>
                  <button type="button" onClick={() => setPageError("")} aria-label="Dismiss error">×</button>
                </div>
              ) : null}
              {!pageError && pageNotice ? (
                <div className="dynamic-admin__toast dynamic-admin__toast--success" role="status">
                  <span className="dynamic-admin__toast-icon" aria-hidden="true">✓</span>
                  <p>{pageNotice}</p>
                  <button type="button" onClick={() => setPageNotice("")} aria-label="Dismiss notification">×</button>
                </div>
              ) : null}
            </div>,
            document.body
          )
        : null}

      <div className="dynamic-admin__layout">
        <aside className="dynamic-admin__sidebar">
          <div className="dynamic-admin__sidebar-heading">
            <div>
              <h2>Your sections</h2>
              <span>{sections.length} configured</span>
            </div>
            <button type="button" onClick={() => loadSections(selectedSectionId)} title="Refresh sections">
              ↻
            </button>
          </div>

          {sections.length === 0 ? (
            <div className="dynamic-admin__sidebar-empty">
              <p>No sections created yet.</p>
              <button type="button" onClick={openCreateSection}>Create your first section</button>
            </div>
          ) : (
            <div className="dynamic-admin__section-list">
              {sections.map((section, index) => {
                const active = getId(section) === selectedSectionId;
                return (
                  <div
                    className={`dynamic-admin__section-entry ${active ? "is-selected" : ""}`}
                    key={getId(section)}
                  >
                    <button
                      type="button"
                      className="dynamic-admin__section-select"
                      onClick={() => setSelectedSectionId(getId(section))}
                    >
                      <span className="dynamic-admin__section-name">{section.title}</span>
                      <span className="dynamic-admin__section-meta">
                        {section.isVisible && section.isActive ? "Public" : "Private"} · {safeArray(section.fields).length} fields
                      </span>
                    </button>
                    <div className="dynamic-admin__section-order">
                      <button type="button" disabled={index === 0} onClick={() => moveSection(index, -1)} aria-label="Move section up">↑</button>
                      <button type="button" disabled={index === sections.length - 1} onClick={() => moveSection(index, 1)} aria-label="Move section down">↓</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        <section className="dynamic-admin__workspace">
          {!selectedSection ? (
            <div className="dynamic-admin__welcome">
              <div className="dynamic-admin__welcome-icon">▦</div>
              <h2>Build your portfolio sections</h2>
              <p>Create a section such as Achievements, Courses, Awards, Publications or any future content category.</p>
              <button type="button" className="dynamic-admin__primary" onClick={openCreateSection}>
                Create your first section
              </button>
            </div>
          ) : (
            <>
              <div className="dynamic-admin__section-header">
                <div className="dynamic-admin__section-heading">
                  <span className="dynamic-admin__eyebrow">Selected section</span>
                  <h2>{selectedSection.title}</h2>
                  {selectedSection.subtitle ? <p>{selectedSection.subtitle}</p> : null}
                  <span className="dynamic-admin__slug">/{selectedSection.slug}</span>
                </div>
                <div className="dynamic-admin__section-actions">
                  <button type="button" className="dynamic-admin__secondary" onClick={() => openEditSection(selectedSection)}>Edit section</button>
                  <button type="button" className="dynamic-admin__secondary" onClick={() => toggleSectionStatus(selectedSection, "isVisible")}>
                    {selectedSection.isVisible ? "Hide from public" : "Make public"}
                  </button>
                  <button type="button" className="dynamic-admin__danger" onClick={() => deleteSection(selectedSection)}>Delete</button>
                </div>
              </div>

              <div className="dynamic-admin__status-strip">
                <span className={selectedSection.isActive ? "is-on" : "is-off"}>
                  {selectedSection.isActive ? "Active" : "Inactive"}
                </span>
                <span className={selectedSection.isVisible ? "is-on" : "is-off"}>
                  {selectedSection.isVisible ? "Public visibility on" : "Public visibility off"}
                </span>
                <span>{activeFields.length} active fields</span>
                <button type="button" onClick={() => toggleSectionStatus(selectedSection, "isActive")}>
                  {selectedSection.isActive ? "Deactivate section" : "Activate section"}
                </button>
              </div>

              <div className="dynamic-admin__items-heading">
                <div>
                  <h3>Section items</h3>
                  <p>Add cards or entries inside this section.</p>
                </div>
                <div className="dynamic-admin__items-tools">
                  <input
                    type="search"
                    value={itemSearch}
                    onChange={(event) => setItemSearch(event.target.value)}
                    placeholder="Search items..."
                    aria-label="Search section items"
                  />
                  <button type="button" className="dynamic-admin__primary" onClick={openCreateItem} disabled={!selectedSection.isActive}>
                    + Add item
                  </button>
                </div>
              </div>

              {loadingItems ? (
                <div className="dynamic-admin__loading">Loading items...</div>
              ) : filteredItems.length === 0 ? (
                <div className="dynamic-admin__empty-items">
                  <h4>No items in this section yet</h4>
                  <p>Use the configured fields to add your first entry.</p>
                  <button type="button" className="dynamic-admin__secondary" onClick={openCreateItem} disabled={!selectedSection.isActive}>
                    Add first item
                  </button>
                </div>
              ) : (
                <div className="dynamic-admin__item-grid">
                  {filteredItems.map((item) => {
                    const itemIndex = items.findIndex(
                      (entry) => getId(entry) === getId(item)
                    );

                    return (
                    <article className="dynamic-admin__item-card" key={getId(item)}>
                      <div className="dynamic-admin__item-card-top">
                        <span className={item.isVisible && item.isActive ? "is-on" : "is-off"}>
                          {item.isVisible && item.isActive ? "Public" : "Hidden"}
                        </span>
                        <div className="dynamic-admin__item-order">
                          <button type="button" disabled={Boolean(itemSearch) || itemIndex <= 0} onClick={() => moveItem(itemIndex, -1)} aria-label="Move item up">↑</button>
                          <button type="button" disabled={Boolean(itemSearch) || itemIndex < 0 || itemIndex === items.length - 1} onClick={() => moveItem(itemIndex, 1)} aria-label="Move item down">↓</button>
                        </div>
                      </div>
                      {item.title ? <h4>{item.title}</h4> : null}
                      {item.subtitle ? <p className="dynamic-admin__item-subtitle">{item.subtitle}</p> : null}
                      {item.description ? <p className="dynamic-admin__item-description">{item.description}</p> :null}
                      <div className="dynamic-admin__item-values">
                        {activeFields.map((field) => {
                          const value = getFieldValue(item, field);
                          if (
                            value === "" ||
                            value === null ||
                            value === undefined ||
                            (Array.isArray(value) && value.length === 0)
                          ) return null;

                          return (
                            <div
                              className={field.type === "single-image" || field.type === "multiple-images"
                                ? "dynamic-admin__item-value dynamic-admin__item-value--media"
                                : "dynamic-admin__item-value"}
                              key={field.key}
                            >
                              <span>{field.label}</span>

                              {field.type === "single-image" ? (
                                value.secureUrl ? (
                                  <img
                                    className="dynamic-admin__item-card-image"
                                    src={value.secureUrl}
                                    alt={value.altText || field.label}
                                    loading="lazy"
                                  />
                                ) : (
                                  <strong>Image unavailable</strong>
                                )
                              ) : field.type === "multiple-images" ? (
                                <div className="dynamic-admin__item-card-images">
                                  {value.map((media, index) => media?.secureUrl ? (
                                    <img
                                      key={media.publicId || `${field.key}-${index}`}
                                      src={media.secureUrl}
                                      alt={media.altText || field.label}
                                      loading="lazy"
                                    />
                                  ) : null)}
                                </div>
                              ) : field.type === "date" ? (
                                <strong>{formatDate(value)}</strong>
                              ) : field.type === "single-link" ? (
                                <strong>
                                  {value.url ? (
                                    <a href={value.url} target="_blank" rel="noreferrer">
                                      {value.label || value.url}
                                    </a>
                                  ) : "Link unavailable"}
                                </strong>
                              ) : field.type === "multiple-links" ? (
                                <strong>
                                  {value.map((link, index) => (
                                    <React.Fragment key={`${link.url || "link"}-${index}`}>
                                      {index > 0 ? " · " : ""}
                                      {link.url ? (
                                        <a href={link.url} target="_blank" rel="noreferrer">
                                          {link.label || link.url}
                                        </a>
                                      ) : null}
                                    </React.Fragment>
                                  ))}
                                </strong>
                              ) : (
                                <strong>
                                  {typeof value === "object"
                                    ? value.label || value.name || "Configured"
                                    : String(value)}
                                </strong>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      {item.timeline?.enabled ? (
                        <DynamicTimeline timeline={item.timeline} compact showDescription={false} />
                      ) : null}
                      <div className="dynamic-admin__item-actions">
                        <button type="button" onClick={() => openEditItem(item)}>Edit</button>
                        <button type="button" onClick={() => toggleItemStatus(item, "isVisible")}>
                          {item.isVisible ? "Hide" : "Show"}
                        </button>
                        <button type="button" className="is-danger" onClick={() => deleteItem(item)}>Delete</button>
                      </div>
                    </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {sectionModalOpen ? (
        <div className="dynamic-admin__modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !saving) setSectionModalOpen(false);
        }}>
          <section className="dynamic-admin__modal" role="dialog" aria-modal="true" aria-labelledby="dynamic-section-modal-title">
            <form onSubmit={saveSection}>
              <div className="dynamic-admin__modal-header">
                <div>
                  <span className="dynamic-admin__eyebrow">Section configuration</span>
                  <h2 id="dynamic-section-modal-title">{editingSectionId ? "Edit section" :"Create section"}</h2>
                </div>
                <button type="button" onClick={() => setSectionModalOpen(false)} disabled={saving} aria-label="Close">×</button>
              </div>

              <div className="dynamic-admin__form-grid">
                <label>
                  Section title *
                  <input
                    value={sectionDraft.title}
                    onChange={(event) => setSectionDraft((current) => ({
                      ...current,
                      title: event.target.value,
                      slug: current.slug ? current.slug : slugify(event.target.value),
                    }))}
                    maxLength={100}
                    required
                    placeholder="e.g. Achievements"
                  />
                </label>
                <label>
                  URL slug
                  <input
                    value={sectionDraft.slug}
                    onChange={(event) => setSectionDraft((current) => ({ ...current, slug: slugify(event.target.value) }))}
                    maxLength={120}
                    placeholder="achievements"
                  />
                </label>
                <label>
                  Subtitle
                  <input
                    value={sectionDraft.subtitle}
                    onChange={(event) => setSectionDraft((current) => ({ ...current, subtitle: event.target.value }))}
                    maxLength={180}
                    placeholder="A short supporting line"
                  />
                </label>
                <label>
                  Display order
                  <input
                    type="number"
                    min="0"
                    value={sectionDraft.displayOrder}
                    onChange={(event) => setSectionDraft((current) => ({ ...current, displayOrder: Number(event.target.value) }))}
                  />
                </label>
                <label className="full">
                  Description
                  <textarea
                    rows={3}
                    value={sectionDraft.description}
                    onChange={(event) => setSectionDraft((current) => ({ ...current, description: event.target.value }))}
                    maxLength={1000}
                    placeholder="Describe what this section contains."
                  />
                </label>
              </div>

              <div className="dynamic-admin__switches">
                <label><input type="checkbox" checked={Boolean(sectionDraft.isActive)} onChange={(event) => setSectionDraft((current) => ({ ...current, isActive: event.target.checked }))} /> Active</label>
                <label><input type="checkbox" checked={Boolean(sectionDraft.isVisible)} onChange={(event) => setSectionDraft((current) => ({ ...current, isVisible: event.target.checked }))} /> Publicly visible</label>
                <label><input type="checkbox" checked={Boolean(sectionDraft.isFeatured)} onChange={(event) => setSectionDraft((current) => ({ ...current, isFeatured: event.target.checked }))} /> Featured</label>
              </div>

              <DynamicFieldEditor
                fields={sectionDraft.fields}
                onChange={(fields) => setSectionDraft((current) => ({ ...current, fields }))}
                disabled={saving}
              />

              <div className="dynamic-admin__public-note">
                <strong>Public display safety</strong>
                <p>Only active and visible sections/items are returned by the public API. Public page placement will be configured in the Public frontend renderer later; this Admin form does not insert content over existing portfolio sections.</p>
              </div>

              <div className="dynamic-admin__modal-actions">
                <button type="button" className="dynamic-admin__secondary" onClick={() => setSectionModalOpen(false)} disabled={saving}>Cancel</button>
                <button type="submit" className="dynamic-admin__primary" disabled={saving}>{saving ? "Saving..." : editingSectionId ? "Save section" : "Create section"}</button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {itemModalOpen && selectedSection ? (
        <div className="dynamic-admin__modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !saving) setItemModalOpen(false);
        }}>
          <section className="dynamic-admin__modal dynamic-admin__modal--wide" role="dialog" aria-modal="true" aria-labelledby="dynamic-item-modal-title">
            <form onSubmit={saveItem}>
              <div className="dynamic-admin__modal-header">
                <div>
                  <span className="dynamic-admin__eyebrow">{selectedSection.title}</span>
                  <h2 id="dynamic-item-modal-title">{editingItemId ? "Edit item" :"Add item"}</h2>
                </div>
                <button type="button" onClick={() => setItemModalOpen(false)} disabled={saving} aria-label="Close">×</button>
              </div>

              <div className="dynamic-admin__form-grid">
                <label>
                  Item title
                  <input
                    value={itemDraft.title}
                    onChange={(event) => setItemDraft((current) => ({ ...current, title: event.target.value }))}
                    maxLength={160}
                    placeholder="Main item title"
                  />
                </label>
                <label>
                  Subtitle
                  <input
                    value={itemDraft.subtitle}
                    onChange={(event) => setItemDraft((current) => ({ ...current, subtitle: event.target.value }))}
                    maxLength={200}
                    placeholder="Optional subtitle"
                  />
                </label>
                <label className="full">
                  Description
                  <textarea
                    rows={3}
                    value={itemDraft.description}
                    onChange={(event) => setItemDraft((current) => ({ ...current, description: event.target.value }))}
                    maxLength={5000}
                    placeholder="Optional item description"
                  />
                </label>
              </div>

              {activeFields.length > 0 ? (
                <div className="dynamic-admin__item-fields">
                  <div className="dynamic-admin__subheading">
                    <h3>Configured fields</h3>
                    <p>Fields are generated from this section's configuration.</p>
                  </div>
                  <div className="dynamic-admin__form-grid">
                    {activeFields.map((field) => (
                      <label className="dynamic-admin__generated-field" key={field.key}>
                        <span>{field.label}{field.isRequired ? " *" : ""}</span>
                        {renderFieldInput(field)}
                        {field.helpText ? <small>{field.helpText}</small> : null}
                      </label>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="dynamic-admin__empty-fields">
                  Is section mein abhi custom fields nahi hain. Section edit karke fields add karein.</div>
              )}

              <div className="dynamic-admin__timeline-editor">
                <div className="dynamic-admin__subheading">
                  <h3>Item timeline (optional)</h3>
                  <p>Independent timeline for this Dynamic Section item.</p>
                </div>
                <label className="dynamic-admin__switch">
                  <input
                    type="checkbox"
                    checked={Boolean(itemDraft.timeline?.enabled)}
                    onChange={(event) => setItemDraft((current) => ({
                      ...current,
                      timeline: { ...EMPTY_TIMELINE, ...(current.timeline || {}), enabled: event.target.checked },
                    }))}
                  />
                  Enable timeline
                </label>

                {itemDraft.timeline?.enabled ? (
                  <>
                    <div className="dynamic-admin__form-grid">
                      <label>
                        Timeline status *
                        <select
                          value={itemDraft.timeline.status || "not-started"}
                          onChange={(event) => {
                            const status = event.target.value;
                            const isActive = ["in-progress", "present"].includes(status);
                            setItemDraft((current) => ({
                              ...current,
                              timeline: {
                                ...current.timeline,
                                status,
                                isOngoing: isActive,
                                endDate: isActive || status === "not-started"
                                  ? ""
                                  : current.timeline.endDate,
                                progressPercentage:
                                  status === "completed"
                                    ? 100
                                    : status === "not-started"
                                      ? 0
                                      : current.timeline.progressPercentage === 100
                                        ? ""
                                        : current.timeline.progressPercentage,
                                endLabel:
                                  status === "completed"
                                    ? "Completed"
                                    : status === "discontinued"
                                      ? "Discontinued"
                                      : current.timeline.endLabel,
                              },
                            }));
                          }}
                        >
                          <option value="not-started">Not Started</option>
                          <option value="in-progress">In Progress</option>
                          <option value="completed">Completed</option>
                          <option value="discontinued">Discontinued</option>
                          <option value="present">Present</option>
                        </select>
                      </label>
                      <label>
                        Start date *
                        <input
                          type="date"
                          value={toDateInputValue(itemDraft.timeline.startDate)}
                          onChange={(event) => setItemDraft((current) => ({
                            ...current,
                            timeline: { ...current.timeline, startDate: event.target.value },
                          }))}
                          required
                        />
                      </label>
                      <label>
                        End date
                        <input
                          type="date"
                          value={toDateInputValue(itemDraft.timeline.endDate)}
                          disabled={!["completed", "discontinued"].includes(itemDraft.timeline.status)}
                          onChange={(event) => setItemDraft((current) => ({
                            ...current,
                            timeline: { ...current.timeline, endDate: event.target.value },
                          }))}
                        />
                        <small>Required only for Completed or Discontinued.</small>
                      </label>
                      <label>
                        Progress percentage
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="1"
                          value={
                            itemDraft.timeline.status === "completed"
                              ? 100
                              : itemDraft.timeline.status === "not-started"
                                ? 0
                                : itemDraft.timeline.progressPercentage ?? ""
                          }
                          disabled={["completed", "not-started"].includes(itemDraft.timeline.status)}
                          placeholder="Optional (0–100)"
                          onChange={(event) => setItemDraft((current) => ({
                            ...current,
                            timeline: {
                              ...current.timeline,
                              progressPercentage: event.target.value === ""
                                ? ""
                                : Number(event.target.value),
                            },
                          }))}
                        />
                      </label>
                      <label>
                        Start label
                        <input
                          value={itemDraft.timeline.startLabel || ""}
                          onChange={(event) => setItemDraft((current) => ({
                            ...current,
                            timeline: { ...current.timeline, startLabel: event.target.value },
                          }))}
                          maxLength={100}
                        />
                      </label>
                      <label>
                        End label
                        <input
                          value={itemDraft.timeline.endLabel || ""}
                          onChange={(event) => setItemDraft((current) => ({
                            ...current,
                            timeline: { ...current.timeline, endLabel: event.target.value },
                          }))}
                          maxLength={100}
                          disabled={!["completed", "discontinued"].includes(itemDraft.timeline.status)}
                        />
                      </label>
                      <label className="full">
                        Timeline description
                        <textarea
                          rows={2}
                          value={itemDraft.timeline.description || ""}
                          onChange={(event) => setItemDraft((current) => ({
                            ...current,
                            timeline: { ...current.timeline, description: event.target.value },
                          }))}
                          maxLength={1000}
                        />
                      </label>
                    </div>
                    {itemDraft.timeline.startDate ? (
                      <DynamicTimeline
                        timeline={itemDraft.timeline}
                        compact
                        showDuration
                        showDescription
                      />
                    ) : null}
                  </>
                ) : null}
              </div>

              <div className="dynamic-admin__switches">
                <label><input type="checkbox" checked={Boolean(itemDraft.isActive)} onChange={(event) => setItemDraft((current) => ({ ...current, isActive: event.target.checked }))} /> Active</label>
                <label><input type="checkbox" checked={Boolean(itemDraft.isFeatured)} onChange={(event) => setItemDraft((current) => ({ ...current,isFeatured: event.target.checked }))} /> Featured</label>
              </div>

              <div className="dynamic-admin__modal-actions">
                <button type="button" className="dynamic-admin__secondary" onClick={() => setItemModalOpen(false)} disabled={saving}>Close</button>
                <button type="button" className="dynamic-admin__secondary" onClick={() => setPreviewOpen(true)} disabled={saving}>Preview</button>
                <button type="submit" className="dynamic-admin__primary" disabled={saving}>{saving ? "Saving..." : editingItemId ? "Save draft" : "Create draft"}</button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {previewOpen && selectedSection ? (
        <div className="dynamic-admin__modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !saving) setPreviewOpen(false);
        }}>
          <section className="dynamic-admin__modal dynamic-admin__modal--wide dynamic-admin__preview-modal" role="dialog" aria-modal="true" aria-label={itemDraft.title || `${selectedSection.title} item preview`}>
            <div className="dynamic-admin__modal-header">
              <div>
                <span className="dynamic-admin__eyebrow">Public-style preview</span>
                {itemDraft.title ? <h2 id="dynamic-item-preview-title" style={{ minWidth: 0, maxWidth: "100%", overflowWrap: "anywhere", wordBreak: "normal", whiteSpace: "normal", boxSizing: "border-box" }}>{itemDraft.title}</h2> : null}
                <p>{selectedSection.title} · Preview only</p>
              </div>
              <button type="button" onClick={() => setPreviewOpen(false)} aria-label="Close preview">×</button>
            </div>
            <div
              className="dynamic-admin__preview-content"
              style={{ minWidth: 0, width: "100%", maxWidth: "100%", boxSizing: "border-box", overflowX: "hidden" }}
            >
              {itemDraft.subtitle ? <h3 style={{ minWidth: 0, maxWidth: "100%", overflowWrap: "anywhere", wordBreak: "normal", whiteSpace: "normal", boxSizing: "border-box" }}>{itemDraft.subtitle}</h3> : null}
              {itemDraft.description ? (
                <p
                  className="dynamic-admin__preview-text"
                  style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", wordBreak: "normal", textAlign: "justify", textJustify: "inter-word", minWidth: 0, width: "100%", maxWidth: "100%", boxSizing: "border-box", marginInline: 0 }}
                >
                  {itemDraft.description}
                </p>
              ) : null}
              {activeFields.map((field) => {
                const value = getPreviewValue(field);
                if (value === undefined || value === null || value === "" || (Array.isArray(value) && !value.length)) return null;
                return (
                  <div className="dynamic-admin__preview-field" key={field.key}>
                    <strong>{field.label}</strong>
                    {field.type === "single-link" ? (
                      <a
                        className="dynamic-admin__preview-text"
                        href={value.url}
                        target="_blank"
                        rel="noreferrer"
                        style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", wordBreak: "normal", textAlign: "justify", textJustify: "inter-word", minWidth: 0, width: "100%", maxWidth: "100%", boxSizing: "border-box", marginInline: 0 }}
                      >
                        {value.label || value.url}
                      </a>
                    ) : field.type === "multiple-links" ? (
                      <div
                        className="dynamic-admin__preview-text"
                        style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", wordBreak: "normal", textAlign: "justify", textJustify: "inter-word", minWidth: 0, width: "100%", maxWidth: "100%", boxSizing: "border-box", marginInline: 0 }}
                      >
                        {value.map((link, index) => (
                          <a key={`${link.url}-${index}`} href={link.url} target="_blank" rel="noreferrer">
                            {link.label || link.url}
                          </a>
                        ))}
                      </div>
                    ) : field.type === "single-image" ? (
                      value.secureUrl ? <img src={value.secureUrl} alt={value.altText || field.label} /> : <span>Image unavailable</span>
                    ) : field.type === "multiple-images" ? (
                      <div className="dynamic-admin__preview-images">{value.map((media) => media.secureUrl ? <img key={media.publicId} src={media.secureUrl} alt={media.altText || field.label} /> : null)}</div>
                    ) : field.type === "date" ? (
                      <span>{formatDate(value)}</span>
                    ) : field.type === "checkbox" && Array.isArray(value) ? (
                      <span>{value.map((entry) => safeArray(field.options).find((option) => String(option.value) === String(entry))?.label || entry).join(", ")}</span>
                    ) : field.type === "checkbox" && safeArray(field.options).length ? (
                      <span>{safeArray(field.options).find((option) => String(option.value) === String(value))?.label || value}</span>
                    ) : field.type === "checkbox" ? (
                      <span>{value ? "Yes" : "No"}</span>
                    ) : (
                      <span
                        className="dynamic-admin__preview-text"
                        style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", wordBreak: "normal", textAlign: "justify", textJustify: "inter-word", minWidth: 0, width: "100%", maxWidth: "100%", boxSizing: "border-box", marginInline: 0 }}
                      >
                        {String(value)}
                      </span>
                    )}
                  </div>
                );
              })}
              {itemDraft.timeline?.enabled ? <DynamicTimeline timeline={itemDraft.timeline} showDuration showDescription /> : null}
            </div>
            <div className="dynamic-admin__modal-actions">
              <button type="button" className="dynamic-admin__secondary" onClick={() => { setPreviewOpen(false); setItemModalOpen(true); }}>Back to edit</button>
              <button type="button" className="dynamic-admin__primary" onClick={publishPreviewedItem} disabled={saving || !editingItemId || Boolean(itemDraft.isVisible)}>
                {saving ? "Publishing..." : itemDraft.isVisible ? "Already published" : "Publish item"}
              </button>
            </div>
            {!editingItemId ? <p className="dynamic-admin__public-note">Pehle Create draft / Save draft karein. Uske baad preview se publish kar sakte hain.</p> : null}
          </section>
        </div>
      ) : null}

      {confirmDialog ? (
        <div className="dynamic-admin__modal-backdrop" role="presentation">
          <section className="dynamic-admin__confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="dynamic-confirm-title" aria-describedby="dynamic-confirm-message">
            <h2 id="dynamic-confirm-title">{confirmDialog.title}</h2>
            <p id="dynamic-confirm-message">{confirmDialog.message}</p>
            <div className="dynamic-admin__modal-actions">
              <button type="button" className="dynamic-admin__secondary" onClick={() => resolveConfirmation(false)}>Cancel</button>
              <button type="button" className="dynamic-admin__danger" onClick={() => resolveConfirmation(true)}>{confirmDialog.confirmLabel}</button>
            </div>
          </section>
        </div>
      ) : null}
    </main>
  );
};

const MEDIA_FIELD_TYPES = new Set(["single-image", "multiple-images"]);

export default DynamicSectionsAdmin;