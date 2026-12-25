import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";

import {
  ArrowDown,
  ArrowRight,
  Download,
  ExternalLink,
  Mail,
  MapPin,
  Sparkles,
  X,
  Eye,
  FileText,
} from "lucide-react";

import { FaGithub, FaLinkedin } from "react-icons/fa";

import "./PublicHome.css";

/* =========================================================
   GENERAL HELPERS
========================================================= */

const asArray = (value) => {
  if (Array.isArray(value)) return value;

  if (value && typeof value === "object") {
    return [value];
  }

  return [];
};

const visibleItem = (item) =>
  item &&
  item.isActive !== false &&
  item.isVisible !== false &&
  item.visible !== false;

const toNumber = (value) => Number(value || 0);

/* =========================================================
   EMAIL HELPERS
========================================================= */

const getEmailAddress = (value) => {
  if (!value) return "";

  const email = String(value).trim();

  if (!email) return "";

  if (email.toLowerCase().startsWith("mailto:")) {
    return email.replace(/^mailto:/i, "").split("?")[0];
  }

  return email;
};

const getGmailComposeUrl = (value) => {
  const email = getEmailAddress(value);

  if (!email || !email.includes("@")) {
    return "";
  }

  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    email
  )}`;
};

/* =========================================================
   DOCUMENT URL HELPERS
========================================================= */

const getDocumentUrl = (document) => {
  if (!document) return "";

  return (
    document.url ||
    document.secureUrl ||
    document.secure_url ||
    document.previewUrl ||
    document.publicUrl ||
    document.signedUrl ||
    document.downloadUrl ||
    document.externalUrl ||
    document.fileUrl ||
    document.cloudinaryUrl ||
    document.path ||
    document.location ||
    ""
  );
};

const getDocumentCacheVersion = (document) => {
  if (!document || typeof document !== "object") return "";

  return (
    document.cacheVersion ||
    document.version ||
    document.updatedAt ||
    document.uploadedAt ||
    document.createdAt ||
    document.publicId ||
    document._id ||
    document.id ||
    ""
  );
};

const appendCacheVersion = (url, version) => {
  if (!url || !version) return url;

  const value = String(url);

  // Preserve temporary and authenticated URLs whose query parameters
  // may be part of their access signature.
  if (
    /^(blob:|data:)/i.test(value) ||
    /[?&](signature|token|auth_token|expires)=/i.test(value)
  ) {
    return value;
  }

  const separator = value.includes("?") ? "&" : "?";
  return `${value}${separator}v=${encodeURIComponent(String(version))}`;
};

const getVersionedDocumentUrl = (document) => {
  const url = getDocumentUrl(document);
  const version = getDocumentCacheVersion(document);

  return appendCacheVersion(url, version);
};

const getDocumentType = (document) => {
  const mimeType = String(
    document?.mimeType ||
      document?.resourceType ||
      document?.type ||
      document?.fileType ||
      ""
  ).toLowerCase();

  const format = String(
    document?.format ||
      document?.extension ||
      ""
  ).toLowerCase();

  const originalName = String(
    document?.originalName ||
      document?.name ||
      document?.fileName ||
      document?.title ||
      ""
  ).toLowerCase();

  const url = String(getDocumentUrl(document)).toLowerCase();

  return {
    mimeType,
    format,
    originalName,
    url,
  };
};

const isImageDocument = (document) => {
  const {
    mimeType,
    format,
    originalName,
    url,
  } = getDocumentType(document);

  return (
    mimeType.startsWith("image/") ||
    mimeType === "image" ||
    ["jpg", "jpeg", "png", "webp", "gif", "svg", "avif"].includes(
      format
    ) ||
    /\.(jpg|jpeg|png|webp|gif|svg|avif)(\?|$)/i.test(
      originalName
    ) ||
    /\.(jpg|jpeg|png|webp|gif|svg|avif)(\?|$)/i.test(url)
  );
};

const isPdfDocument = (document) => {
  const {
    mimeType,
    format,
    originalName,
    url,
  } = getDocumentType(document);

  return (
    mimeType === "application/pdf" ||
    mimeType === "pdf" ||
    format === "pdf" ||
    originalName.endsWith(".pdf") ||
    /\.pdf(\?|$)/i.test(url)
  );
};

/* =========================================================
   MEDIA COLLECTION HELPERS
========================================================= */

const getMediaItems = (item, fields = []) => {
  if (!item) return [];

  const collected = [];

  fields.forEach((field) => {
    const value = item?.[field];

    if (Array.isArray(value)) {
      collected.push(...value);
    } else if (value && typeof value === "object") {
      collected.push(value);
    }
  });

  const directDocumentFields = [
    "document",
    "file",
    "attachment",
    "image",
    "media",
  ];

  directDocumentFields.forEach((field) => {
    const value = item?.[field];

    if (Array.isArray(value)) {
      collected.push(...value);
    } else if (value && typeof value === "object") {
      collected.push(value);
    }
  });

  const uniqueMedia = [];
  const usedKeys = new Set();

  collected.forEach((mediaItem, index) => {
    if (!mediaItem) return;

    const url = getDocumentUrl(mediaItem);

    if (!url) return;

    const uniqueKey =
      mediaItem?._id ||
      mediaItem?.id ||
      mediaItem?.publicId ||
      url ||
      `media-${index}`;

    if (usedKeys.has(uniqueKey)) return;

    usedKeys.add(uniqueKey);
    uniqueMedia.push(mediaItem);
  });

  return uniqueMedia;
};

/* =========================================================
   MEDIA PREVIEW COMPONENT
========================================================= */

function MediaPreview({
  items = [],
  className = "public-media-gallery",
}) {
  const media = asArray(items)
    .filter((item) => Boolean(getDocumentUrl(item)))
    .sort(
      (a, b) =>
        toNumber(a?.displayOrder) -
        toNumber(b?.displayOrder)
    );

  if (media.length === 0) return null;

  return (
    <div className={className}>
      {media.map((item, index) => {
        const url = getVersionedDocumentUrl(item);
        const label =
          item?.originalName ||
          item?.name ||
          item?.fileName ||
          item?.title ||
          `Document ${index + 1}`;

        const key =
          item?._id ||
          item?.id ||
          item?.publicId ||
          `${url}-${index}`;

        return (
          <a
            key={key}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="public-media-item public-media-open-button"
            aria-label={`Open ${label}`}
          >
            {isImageDocument(item) ? (
              <img
                src={url}
                alt={label}
                loading="lazy"
                decoding="async"
              />
            ) : (
              <>
                <FileText size={22} />
                <span>View document</span>
              </>
            )}
            <span className="public-media-item-label">
              {isImageDocument(item) ? "View image" : "Open document"}
            </span>
          </a>
        );
      })}
    </div>
  );
}

/* =========================================================
   DETAIL MODAL
========================================================= */

const getItemMedia = (item) =>
  getMediaItems(item, [
    "images",
    "documents",
    "media",
    "attachments",
    "files",
  ]);

const renderValue = (value) => {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.filter(Boolean).join(", ");
  return String(value);
};

/* Render the Markdown formatting saved by the Admin description editor. */
const renderMarkdownInline = (value, keyPrefix = "markdown") => {
  const text = String(value ?? "");
  const pattern = /(\*\*|__)(.+?)\1|<strong\b[^>]*>([\s\S]*?)<\/strong>|<b\b[^>]*>([\s\S]*?)<\/b>/gi;
  const parts = [];
  let lastIndex = 0;
  let match;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    parts.push(
      <strong key={`${keyPrefix}-bold-${match.index}`}>
        {match[2] ?? match[3] ?? match[4]}
      </strong>
    );
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts.length ? parts : text;
};

function MarkdownDescription({ value, className = "" }) {
  if (value === null || value === undefined || value === "") return null;

  const lines = String(value).replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let paragraph = [];

  const flushParagraph = () => {
    if (!paragraph.length) return;
    blocks.push(
      <p key={`paragraph-${blocks.length}`}>
        {paragraph.map((line, index) => (
          <span key={`line-${index}`}>
            {index > 0 && " "}
            {renderMarkdownInline(line, `paragraph-${blocks.length}-${index}`)}
          </span>
        ))}
      </p>
    );
    paragraph = [];
  };

  lines.forEach((line, index) => {
    const heading = line.match(/^\s*(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      flushParagraph();
      const level = Math.min(heading[1].length, 6);
      const HeadingTag = `h${level}`;
      blocks.push(
        <HeadingTag key={`heading-${index}`}>
          {renderMarkdownInline(heading[2], `heading-${index}`)}
        </HeadingTag>
      );
    } else if (!line.trim()) {
      flushParagraph();
    } else {
      paragraph.push(line);
    }
  });

  flushParagraph();

  return <div className={`public-markdown-content ${className}`.trim()}>{blocks}</div>;
}

function DetailRow({ label, value }) {
  const formatted = renderValue(value);

  if (!formatted) return null;

  return (
    <div className="public-detail-row">
      <span>{label}</span>
      <strong className="public-readable-copy public-dynamic-field-value">
        {label === "Status" && formatted ? (
          <>
            <span style={{ fontSize: "1.3em", fontWeight: "inherit", lineHeight: 1 }}>
              {formatted.charAt(0)}
            </span>
            {formatted.slice(1)}
          </>
        ) : formatted}
      </strong>
    </div>
  );
}

function DetailsModal({ detail, onClose }) {
  const [verificationUnavailable, setVerificationUnavailable] = useState(false);

  /* -------------------------------------------------------
     SCROLL LOCK (JS fallback)
     The CSS also has `body:has(.public-detail-backdrop)`,
     but :has() isn't supported on every phone/browser.
     This effect guarantees the background never scrolls
     behind the modal, on any device, regardless of :has()
     support. It also lets Escape close the modal.
  ------------------------------------------------------- */
  useEffect(() => {
    if (!detail?.item) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose?.();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [detail, onClose]);

  if (!detail?.item) return null;

  const { type, item } = detail;
  const media = getItemMedia(item);
  const title =
    type === "project"
      ? item?.title
      : type === "experience"
        ? item?.role
        : type === "education"
          ? item?.degreeName
          : item?.certificateName;

  const subtitle =
    type === "project"
      ? item?.category || item?.projectType
      : type === "experience"
        ? item?.companyName
        : type === "education"
          ? item?.institutionName
          : item?.issuingOrganization;

  return createPortal(
  <div
    className="public-detail-backdrop"
      role="presentation"
      onClick={onClose}
    >
      <div
        className="public-detail-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="public-detail-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="public-detail-header">
          <div>
            <span className="public-section-eyebrow">
              {type.toUpperCase()}
            </span>
            <h2 id="public-detail-title">{title || "Details"}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>

          <button
            type="button"
            className="public-detail-close"
            onClick={onClose}
            aria-label="Close details"
          >
            <X size={20} />
          </button>
        </div>

        <div className="public-detail-content">
          {type === "project" && (
            <>
              <DetailRow label="Status" value={item?.status} />
              <DetailRow label="Role" value={item?.role} />
              <DetailRow label="Technologies" value={item?.technologies} />
              <DetailRow label="Category" value={item?.category || item?.projectType} />

              {(item?.githubUrl || item?.liveDemoUrl || asArray(item?.links).some(visibleItem)) && (
                <div className="public-detail-links">
                  {item?.githubUrl && (
                    <a
                      className="public-detail-link"
                      href={item.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      GitHub <ExternalLink size={14} />
                    </a>
                  )}
                  {item?.liveDemoUrl && (
                    <a
                      className="public-detail-link"
                      href={item.liveDemoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Live Demo <ExternalLink size={14} />
                    </a>
                  )}
                  {asArray(item?.links).filter(visibleItem).map((link, index) => (
                    <a
                      key={link?._id || link?.id || link?.url || index}
                      className="public-detail-link"
                      href={link?.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {link?.label || "Open link"} <ExternalLink size={14} />
                    </a>
                  ))}
                </div>
              )}

              {item?.features && (
                <DetailRow label="Features" value={item.features} />
              )}
            </>
          )}

          {type === "experience" && (
            <>
              <DetailRow
                label="Duration"
                value={dateRange(item?.startDate, item?.endDate, item?.currentlyWorking)}
              />
              <DetailRow
                label="Work mode"
                value={
                  item?.workMode
                    ? `${String(item.workMode).charAt(0).toUpperCase()}${String(item.workMode).slice(1)}`
                    : ""
                }
              />
              <DetailRow label="Technologies" value={item?.technologies} />
              <DetailRow label="Skills" value={item?.skills} />
              <ExperienceTimelineView
                item={item}
                entries={getTimelineEntries(item)}
                companyWebsite={item?.companyWebsite}
                certificateUrl={item?.certificateUrl}
              />
              {media.length > 0 && (
                <div className="public-detail-media-section">
                  <h3>Documents & media</h3>
                  <MediaPreview
                    items={media}
                    className="public-detail-media"
                  />
                </div>
              )}
              {item?.description && (
                <MarkdownDescription
                  className="public-detail-description public-readable-copy"
                  value={item.description}
                />
              )}
              {Array.isArray(item?.responsibilities) && item.responsibilities.filter((entry) => String(entry ?? "").trim()).length > 0 && (
                <div className="public-detail-media-section public-detail-responsibilities">
                  <h3>Responsibilities</h3>
                  <ul>
                    {item.responsibilities
                      .filter((entry) => String(entry ?? "").trim())
                      .map((responsibility, index) => (
                        <li key={`${index}-${String(responsibility)}`}>
                          <MarkdownDescription value={String(responsibility)} />
                        </li>
                      ))}
                  </ul>
                </div>
              )}
            </>
          )}

          {type === "education" && (
            <>
              <DetailRow label="Education level" value={item?.educationLevel} />
              <DetailRow label="Field of study" value={item?.fieldOfStudy} />
              <DetailRow label="Board / University" value={item?.boardOrUniversity} />
              <DetailRow label="Location" value={item?.location} />
              <DetailRow label="Duration" value={dateRange(item?.startDate, item?.endDate, item?.currentlyStudying)} />
              <DetailRow label="Grade" value={item?.grade} />
              <DetailRow label="Percentage" value={item?.percentage !== "" && item?.percentage !== null && item?.percentage !== undefined ? `${item.percentage}%` : ""} />
              <DetailRow label="CGPA" value={item?.cgpa} />

              {Array.isArray(item?.highlights) && item.highlights.filter((entry) => String(entry ?? "").trim()).length > 0 && (
                <div className="public-detail-media-section public-education-highlights">
                  <h3>Highlights</h3>
                  <ul>
                    {item.highlights
                      .filter((entry) => String(entry ?? "").trim())
                      .map((highlight, index) => (
                        <li key={`${index}-${String(highlight)}`}>
                          {String(highlight)}
                        </li>
                      ))}
                  </ul>
                </div>
              )}

              <div className="public-detail-links public-education-verification">
                {item?.officialVerificationUrl ? (
                  <a
                    className="public-detail-link"
                    href={item.officialVerificationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Verify result <ExternalLink size={14} />
                  </a>
                ) : (
                  <button
                    type="button"
                    className="public-detail-link"
                    onClick={() => setVerificationUnavailable(true)}
                    aria-describedby="public-education-verification-message"
                  >
                    Verify result <ExternalLink size={14} />
                  </button>
                )}
                {verificationUnavailable && !item?.officialVerificationUrl && (
                  <span
                    id="public-education-verification-message"
                    className="public-education-verification-message"
                    role="status"
                  >
                    Official verification URL is not available yet.
                  </span>
                )}
              </div>

              <div className="public-detail-description public-readable-copy">
                {item?.description}
              </div>
            </>
          )}

          {type === "certification" && (
            <>
              <DetailRow label="Issue date" value={formatDate(item?.issueDate)} />
              <DetailRow label="Expiry date" value={formatDate(item?.expiryDate)} />
              <DetailRow label="Credential ID" value={item?.credentialId} />
              <DetailRow label="Technologies" value={item?.technologies} />
              <DetailRow label="Skills" value={item?.skills} />
              <div className="public-detail-description public-readable-copy">
                {item?.description}
              </div>
            </>
          )}

          {type !== "project" && type !== "experience" && media.length > 0 && (
            <div className="public-detail-media-section">
              <h3>Documents & media</h3>
              <MediaPreview
                items={media}
                className={type === "education" ? "public-detail-media public-education-media" : "public-detail-media"}
              />
            </div>
          )}

          {type === "certification" && (
            <div
              className="public-certification-verification"
              style={{
                display: "flex",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "10px",
                marginTop: "14px",
                width: "100%",
              }}
            >
              {item?.credentialUrl ? (
                <a
                  className="public-detail-link public-certification-verify-button"
                  href={item.credentialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "7px",
                    width: "fit-content",
                    maxWidth: "100%",
                    minHeight: "36px",
                    padding: "8px 14px",
                    flex: "0 1 auto",
                    whiteSpace: "normal",
                    textAlign: "center",
                    boxSizing: "border-box",
                  }}
                >
                  Verify credential <ExternalLink size={14} />
                </a>
              ) : (
                <>
                  <button
                    type="button"
                    className="public-detail-link public-certification-verify-button"
                    disabled
                    aria-describedby="public-certification-verification-message"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "7px",
                      width: "fit-content",
                      maxWidth: "100%",
                      minHeight: "36px",
                      padding: "8px 14px",
                      flex: "0 1 auto",
                      whiteSpace: "normal",
                      textAlign: "center",
                      boxSizing: "border-box",
                      cursor: "not-allowed",
                      opacity: 0.7,
                    }}
                  >
                    Verify credential <ExternalLink size={14} />
                  </button>
                  <span
                    id="public-certification-verification-message"
                    className="public-education-verification-message"
                    role="status"
                    style={{
                      flex: "1 1 180px",
                      minWidth: 0,
                    }}
                  >
                    Verification link is not available yet.
                  </span>
                </>
              )}
            </div>
          )}

          {type === "project" && media.length > 0 && (
            <div className="public-detail-media-section">
              <h3>Documents & media</h3>
              <MediaPreview
                items={media}
                className="public-detail-media"
              />
            </div>
          )}

          {type === "project" && (item?.fullDescription || item?.description || item?.shortDescription) && (
            <MarkdownDescription
              className="public-detail-description public-readable-copy"
              value={item?.fullDescription || item?.description || item?.shortDescription}
            />
          )}
             </div>
      </div>
    </div>,
    document.body
  );
}
/* =========================================================
   DATE HELPERS
========================================================= */

const formatDate = (value) => {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  });
};

const dateRange = (
  startDate,
  endDate,
  current
) => {
  const start = formatDate(startDate);
  const end = current
    ? "Present"
    : formatDate(endDate);

  if (!start && !end) return "";

  return `${start || ""}${
    start || end ? " — " : ""
  }${end || ""}`.replace(
    /\s+—\s+$/,
    ""
  );
};

/* =========================================================
   EXPERIENCE TIMELINE HELPERS
   Uses only timeline entries supplied by the public API.
========================================================= */

const getTimelineEntries = (item) => {
  const timeline = item?.timeline;

  // A timeline settings object is configuration, not a milestone.
  // Only explicit item arrays are used; otherwise the experience timeline
  // is generated from the record's own startDate/endDate.
  const rawEntries = Array.isArray(timeline)
    ? timeline
    : timeline?.items || timeline?.entries || timeline?.milestones || [];
  const entries = Array.isArray(rawEntries) ? rawEntries : [];

  return entries
    .filter(visibleItem)
    .sort(
      (a, b) =>
        toNumber(a?.displayOrder) -
        toNumber(b?.displayOrder)
    );
};

/* =========================================================
   SECTION HEADING
========================================================= */

function SectionHeading({
  eyebrow,
  title,
  description,
}) {
  return (
    <div className="public-section-heading">
      <span className="public-section-eyebrow">
        {eyebrow}
      </span>

      <h2>{title}</h2>

      {description && <p>{description}</p>}
    </div>
  );
}


/* =========================================================
   ADMIN-DRIVEN DYNAMIC SECTIONS
   Each section owns its own item collection and grid.
========================================================= */

const getDynamicValue = (item, field) => {
  const key = field?.key;
  if (!key) return "";

  const rawValues = item?.values ?? item?.fieldValues ?? {};
  const values = Array.isArray(rawValues)
    ? rawValues.reduce((result, entry) => {
        if (entry?.fieldKey) result[entry.fieldKey] = entry.value;
        return result;
      }, {})
    : rawValues && typeof rawValues === "object"
      ? rawValues
      : {};

  if (values[key] !== undefined && values[key] !== null) return values[key];

  const type = String(field?.type || "").toLowerCase();
  if (["single-link", "url", "link"].includes(type)) {
    return item?.links?.find((entry) => entry?.fieldKey === key) || item?.[key] || "";
  }
  if (type === "multiple-links") {
    return asArray(item?.links).filter((entry) => entry?.fieldKey === key);
  }
  if (["single-image", "single-file", "single-document"].includes(type)) {
    return item?.media?.find((entry) => entry?.fieldKey === key) || item?.[key] || "";
  }
  if (["multiple-images", "multiple-files", "multiple-documents"].includes(type)) {
    return asArray(item?.media).filter((entry) => entry?.fieldKey === key);
  }
  return item?.[key] ?? "";
};

const getDynamicOptionLabel = (field, rawValue) => {
  const value = String(rawValue ?? "");
  const option = asArray(field?.options).find(
    (entry) => String(entry?.value ?? entry) === value
  );
  return option?.label || (typeof option === "string" ? option : "") || value;
};

const displayDynamicValue = (value, field) => {
  if (value === null || value === undefined || value === "") return null;

  const type = String(field?.type || "").toLowerCase();
  if (type === "checkbox") {
    if (!asArray(field?.options).length) return value ? "Yes" : "No";
    const selected = Array.isArray(value) ? value : [value];
    return selected
      .filter((entry) => entry !== null && entry !== undefined && entry !== "")
      .map((entry) => getDynamicOptionLabel(field, entry))
      .filter(Boolean)
      .join(", ");
  }

  if (type === "select") {
    const selected = Array.isArray(value) ? value : [value];
    return selected
      .map((entry) => getDynamicOptionLabel(field, entry))
      .filter(Boolean)
      .join(", ");
  }

  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) {
    return value.map((entry) =>
      typeof entry === "object"
        ? entry?.label || entry?.name || entry?.value || entry?.title || ""
        : entry
    ).filter(Boolean).join(", ");
  }
  if (typeof value === "object") {
    return value?.label || value?.name || value?.value || value?.title || "";
  }
  return String(value);
};

const getDynamicFieldMedia = (value, field) => {
  const entries = Array.isArray(value) ? value : value ? [value] : [];
  return entries.map((entry) => {
    if (typeof entry === "string") {
      return { url: entry, name: field?.label || "Media" };
    }
    return entry;
  }).filter((entry) => Boolean(getDocumentUrl(entry)));
};

function DynamicField({ field, item }) {
  const value = getDynamicValue(item, field);
  const type = String(field?.type || "text").toLowerCase();
  const label = field?.label || field?.key || "Detail";

  if (["single-image", "multiple-images", "image", "file", "document", "media", "single-file", "multiple-files", "single-document", "multiple-documents"].includes(type)) {
    const media = getDynamicFieldMedia(value, field);
    if (!media.length) return null;
    return (
      <div className="public-dynamic-field public-dynamic-field-media">
        <span>{label}</span>
        <MediaPreview items={media} className="public-dynamic-media" />
      </div>
    );
  }

  if (["single-link", "multiple-links", "url", "link"].includes(type)) {
    const entries = (Array.isArray(value) ? value : value ? [value] : [])
      .map((entry) => typeof entry === "string" ? { url: entry } : entry)
      .filter((entry) => entry?.url || entry?.href);

    // Empty optional URL fields must not appear in the public details.
    if (!entries.length) return null;

    const isCredentialField = /credential|certificate|verification/i.test(label);

    return (
      <div className="public-dynamic-field public-dynamic-field-links">
        <span>{label}</span>
        <div className="public-dynamic-field-link-list">
          {entries.map((entry, index) => {
            const href = entry?.url || entry?.href;
            const buttonLabel = entry?.label || entry?.title || (isCredentialField ? "Show credential" : "Open URL");
            return (
              <a
                key={entry?._id || entry?.id || `${href}-${index}`}
                className="public-view-details-button public-dynamic-link-button"
                href={href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {buttonLabel} <ExternalLink size={14} />
              </a>
            );
          })}
        </div>
      </div>
    );
  }

  const isMultilineField = ["textarea", "text-area", "multiline", "multiline-text", "multi-line-text", "long-text"].includes(type);
  const formatted = type === "date"
    ? formatTimelineDate(value)
    : isMultilineField && Array.isArray(value)
      ? value.map((entry) => typeof entry === "object" ? entry?.label || entry?.name || entry?.value || entry?.title || "" : entry).filter(Boolean).join("\n")
      : displayDynamicValue(value, field);
  if (formatted === null || formatted === "") return null;
  return (
    <div className={`public-dynamic-field${isMultilineField ? " public-dynamic-field-multiline" : ""}`}>
      <span>{label}</span>
      <strong className="public-readable-copy" style={isMultilineField ? { whiteSpace: "pre-line", display: "block" } : undefined}>{formatted}</strong>
    </div>
  );
}

const parseLocalCalendarDate = (value) => {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : new Date(value.getFullYear(), value.getMonth(), value.getDate());
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return date.getFullYear() === Number(match[1]) && date.getMonth() === Number(match[2]) - 1 && date.getDate() === Number(match[3]) ? date : null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
};

const formatTimelineDate = (value) => {
  const date = parseLocalCalendarDate(value);
  return date ? date.toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" }) : "";
};

const getDynamicTimelineModel = (timeline) => {
  if (!timeline || typeof timeline !== "object" || timeline.enabled !== true) return null;

  const status = ["not-started", "in-progress", "completed", "discontinued", "present"].includes(timeline.status)
    ? timeline.status
    : timeline.isOngoing ? "present" : timeline.endDate ? "completed" : "not-started";
  const active = ["in-progress", "present"].includes(status);
  const terminal = ["completed", "discontinued"].includes(status);
  const start = parseLocalCalendarDate(timeline.startDate);
  const end = active ? new Date() : parseLocalCalendarDate(timeline.endDate);

  if (!start || (status !== "not-started" && !end)) return { invalid: true, status };
  if (status === "not-started") {
    return {
      status, statusLabel: "Not Started", duration: "Not started",
      startLabel: timeline.startLabel || "Planned",
      startDate: formatTimelineDate(start), milestones: [],
      progress: timeline.progressPercentage, description: timeline.description,
    };
  }
  if (end < start) return { invalid: true, status };

  let totalMonths = (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth();
  if (end.getDate() < start.getDate()) totalMonths -= 1;
  totalMonths = Math.max(0, totalMonths);

  const years = Math.floor(totalMonths / 12);
  const remainingMonths = totalMonths % 12;
  const milestones = [];
  const monthName = (date) => date.toLocaleDateString("en-US", { month: "short" });

  // Use real calendar labels. Short timelines are month-based; longer ones
  // use actual years rather than relative "Year 1 / Year 2" labels.
  if (totalMonths < 12) {
    for (let offset = 1; offset <= totalMonths; offset += 1) {
      const date = new Date(start.getFullYear(), start.getMonth() + offset, 1);
      milestones.push({
        label: monthName(date),
        date: String(date.getFullYear()),
        current: active && offset === totalMonths,
        terminal: terminal && offset === totalMonths,
      });
    }
    if (totalMonths === 0) {
      milestones.push({
        label: active ? "Present" : (timeline.endLabel || "Completed"),
        date: String(end.getFullYear()),
        current: active,
        terminal,
      });
    }
  } else {
    for (let offset = 1; offset <= years; offset += 1) {
      const date = new Date(start.getFullYear() + offset, start.getMonth(), 1);
      milestones.push({
        label: String(date.getFullYear()),
        date: active && offset === years
          ? "Present"
          : terminal && offset === years
            ? (timeline.endLabel || (status === "discontinued" ? "Discontinued" : "Completed"))
            : "",
        current: active && offset === years && remainingMonths === 0,
        terminal: terminal && offset === years && remainingMonths === 0,
      });
    }

    // Preserve the remainder in a compact month milestone instead of
    // creating a tall vertical list or repeating the same calendar year.
    if (remainingMonths > 0) {
      const remainderDate = new Date(start.getFullYear() + years, start.getMonth() + remainingMonths, 1);
      milestones.push({
        label: `${remainingMonths} ${remainingMonths === 1 ? "month" : "months"}`,
        date: String(remainderDate.getFullYear()),
        current: active,
        terminal,
      });
    }
  }

  const duration = years
    ? `${years} ${years === 1 ? "year" : "years"}${remainingMonths ? ` ${remainingMonths} ${remainingMonths === 1 ? "month" : "months"}` : ""}`
    : totalMonths ? `${totalMonths} ${totalMonths === 1 ? "month" : "months"}` : "Less than 1 month";

  return {
    status,
    statusLabel: ({ "in-progress": "In Progress", completed: "Completed", discontinued: "Discontinued", present: "Present" })[status] || status,
    duration,
    usesCalendarYears: totalMonths >= 12,
    startLabel: timeline.startLabel || "Started",
    startDate: formatTimelineDate(start),
    milestones,
    progress: timeline.progressPercentage,
    description: timeline.description,
  };
};

function DynamicTimelineView({ timeline }) {
  const model = getDynamicTimelineModel(timeline);
  if (!model) return null;
  if (model.invalid) {
    return <div className="public-dynamic-timeline public-dynamic-timeline-invalid">Timeline details are incomplete. Please check the dates in Admin.</div>;
  }

  const progress = model.progress === "" || model.progress === null || model.progress === undefined ? null : Number(model.progress);
  const hasProgress = Number.isFinite(progress) && progress >= 0 && progress <= 100;
  const startDate = parseLocalCalendarDate(timeline?.startDate);
  const milestones = [
    {
      label: startDate && model.duration !== "Not started"
        ? (model.usesCalendarYears ? String(startDate.getFullYear()) : startDate.toLocaleDateString("en-US", { month: "short" }))
        : model.startLabel,
      date: startDate && model.duration !== "Not started" ? String(startDate.getFullYear()) : model.startDate,
      start: true,
    },
    ...model.milestones,
  ];

  return (
    <section className={`public-dynamic-timeline public-dynamic-timeline--${model.status}`} aria-label="Item timeline">
      <div className="public-dynamic-timeline-top">
        <div className="public-dynamic-timeline-heading">
          <strong>Timeline</strong>
          <span>{model.duration}</span>
        </div>
        <span className={`public-dynamic-timeline-status public-dynamic-timeline-status--${model.status}`}>
          <i aria-hidden="true" />{model.statusLabel}
        </span>
      </div>
      {hasProgress && (
        <div className="public-dynamic-timeline-progress-wrap">
          <div><span>Progress</span><strong>{progress}%</strong></div>
          <div className="public-dynamic-timeline-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
            <span style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}
      {model.description && <p className="public-readable-copy">{model.description}</p>}
      <div className="public-dynamic-timeline-scroll" role="region" aria-label="Timeline milestones" tabIndex={0}>
        <ol className="public-dynamic-timeline-track">
          {milestones.map((milestone, index) => (
            <li className={`public-dynamic-timeline-step${milestone.current ? " is-current" : ""}${milestone.start ? " is-start" : ""}${milestone.terminal ? " is-terminal" : ""}`} key={`${milestone.label}-${milestone.date}-${index}`}>
              <span className="public-dynamic-timeline-dot" />
              <div><strong>{milestone.label}</strong>{milestone.date && <span>{milestone.date}</span>}</div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function ExperienceTimelineView({ item, entries = [], companyWebsite = "", certificateUrl = "" }) {
  const start = parseLocalCalendarDate(item?.startDate);
  const end = item?.currentlyWorking ? new Date() : parseLocalCalendarDate(item?.endDate);

  const experienceMonths = start && end && end >= start
    ? Math.max(0, (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth())
    : null;
  const useMonthLabels = experienceMonths !== null && experienceMonths < 12;

  const explicitMilestones = entries
    .map((entry, index) => {
      const date = parseLocalCalendarDate(entry?.startDate || entry?.date || entry?.endDate);
      const year = date ? date.getFullYear() : Number(entry?.year);
      if (!date && !Number.isFinite(year)) return null;
      return {
        label: date
          ? useMonthLabels ? date.toLocaleDateString("en-US", { month: "short" }) : String(year)
          : String(year),
        date: entry?.isCurrent === true || entry?.status === "present" ? "Present" : "",
        description: entry?.description || "",
        current: entry?.isCurrent === true || ["present", "in-progress"].includes(entry?.status),
        sortValue: date ? date.getTime() : year * 366 * 86400000,
        id: entry?._id || entry?.id || `${year}-${index}`,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.sortValue - b.sortValue);

  let milestones = explicitMilestones;
  if (!milestones.length && start && end && end >= start) {
    const totalMonths = Math.max(
      0,
      (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth()
    );

    if (totalMonths < 12) {
      milestones = Array.from({ length: totalMonths + 1 }, (_, index) => {
        const date = new Date(start.getFullYear(), start.getMonth() + index, 1);
        const isLast = index === totalMonths;
        return {
          id: `month-${date.getFullYear()}-${date.getMonth()}`,
          label: date.toLocaleDateString("en-US", { month: "short" }),
          date: String(date.getFullYear()),
          current: Boolean(item?.currentlyWorking) && isLast,
        };
      });
    } else {
      const firstYear = start.getFullYear();
      const lastYear = end.getFullYear();
      milestones = Array.from({ length: Math.min(lastYear - firstYear + 1, 60) }, (_, index) => {
        const year = firstYear + index;
        const isLast = year === lastYear;
        return {
          id: `year-${year}`,
          label: String(year),
          date: Boolean(item?.currentlyWorking) && isLast ? "Present" : "",
          current: Boolean(item?.currentlyWorking) && isLast,
        };
      });
    }
  }

  // Remove duplicate calendar labels and keep the first occurrence.
  const seen = new Set();
  milestones = milestones.filter((milestone) => {
    const key = String(milestone.label || "").trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  if (!milestones.length) return null;

  return (
    <section className="public-experience-timeline" aria-label="Experience timeline">
      <div className="public-experience-timeline-heading">
        <span>EXPERIENCE TIMELINE</span>
        {(companyWebsite || certificateUrl) && (
          <div className="public-detail-links">
            {companyWebsite && (
              <a
                className="public-detail-link"
                href={companyWebsite}
                target="_blank"
                rel="noopener noreferrer"
              >
                Company Website <ExternalLink size={14} />
              </a>
            )}
            {certificateUrl && (
              <a
                className="public-detail-link"
                href={certificateUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Certificate <ExternalLink size={14} />
              </a>
            )}
          </div>
        )}
      </div>
      <div className="public-experience-timeline-scroll" role="region" aria-label="Experience milestones" tabIndex={0}>
        <ol className="public-experience-timeline-track">
          {milestones.map((milestone, index) => (
            <li
              className={`public-experience-timeline-step${milestone.current ? " is-current" : ""}`}
              key={milestone.id || `${milestone.label}-${index}`}
            >
              <span className="public-experience-timeline-marker" aria-hidden="true" />
              <div className="public-experience-timeline-content">
                <strong>{milestone.label}</strong>
                {milestone.date && <span className="public-experience-timeline-date">{milestone.date}</span>}
                {milestone.description && <p className="public-readable-copy">{milestone.description}</p>}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function DynamicSectionBlock({ section }) {
  const [selectedItem, setSelectedItem] = useState(null);

  useEffect(() => {
    if (!selectedItem) return undefined;

    const scrollY = window.scrollY || window.pageYOffset || 0;
    const body = document.body;
    const html = document.documentElement;
    const previousBodyStyles = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: body.style.overflow,
      touchAction: body.style.touchAction,
    };
    const previousHtmlStyles = {
      overflow: html.style.overflow,
      overscrollBehavior: html.style.overscrollBehavior,
    };

    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";
    body.style.overflow = "hidden";
    body.style.touchAction = "none";
    html.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";

    const handleKeyDown = (event) => {
      if (event.key === "Escape") setSelectedItem(null);
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      body.style.position = previousBodyStyles.position;
      body.style.top = previousBodyStyles.top;
      body.style.left = previousBodyStyles.left;
      body.style.right = previousBodyStyles.right;
      body.style.width = previousBodyStyles.width;
      body.style.overflow = previousBodyStyles.overflow;
      body.style.touchAction = previousBodyStyles.touchAction;
      html.style.overflow = previousHtmlStyles.overflow;
      html.style.overscrollBehavior = previousHtmlStyles.overscrollBehavior;
      window.removeEventListener("keydown", handleKeyDown);
      window.scrollTo(0, scrollY);
    };
  }, [selectedItem]);

  const items = asArray(section?.items)
    .filter(visibleItem)
    .sort((a, b) => toNumber(a?.displayOrder) - toNumber(b?.displayOrder));
  const fields = asArray(section?.fields)
    .filter((field) => field?.isActive !== false && field?.isVisible !== false && field?.visible !== false)
    .sort((a, b) => toNumber(a?.displayOrder) - toNumber(b?.displayOrder));

  if (!items.length) return null;

  const getItemFields = (item) => fields.filter((field) => {
    const value = getDynamicValue(item, field);
    const type = String(field?.type || "").toLowerCase();

    if (["single-link", "multiple-links", "url", "link"].includes(type)) {
      const entries = (Array.isArray(value) ? value : value ? [value] : [])
        .map((entry) => typeof entry === "string" ? { url: entry } : entry)
        .filter((entry) => entry?.url || entry?.href);
      return entries.length > 0;
    }

    if (["single-image", "multiple-images", "image", "file", "document", "media", "single-file", "multiple-files", "single-document", "multiple-documents"].includes(type)) {
      return getDynamicFieldMedia(value, field).length > 0;
    }

    return value !== "" && value !== null && value !== undefined &&
      (Array.isArray(value) ? value.length > 0 : true);
  });

  const getItemLinks = (item) =>
    asArray(item?.links).filter((entry) => visibleItem(entry) && !entry?.fieldKey);

  const getItemMedia = (item) =>
    asArray(item?.media).filter((entry) => entry && !entry?.fieldKey && getDocumentUrl(entry));

  const closeDetails = () => setSelectedItem(null);

  return (
    <section className="public-dynamic-group" data-section-id={section?._id || section?.id || section?.slug}>
      <SectionHeading
        eyebrow={section?.eyebrow || "DYNAMIC / PORTFOLIO"}
        title={section?.title || "More"}
        description={section?.subtitle || section?.description}
      />

      <div className="public-card-grid public-dynamic-grid">
        {items.map((item, index) => {
          const itemFields = getItemFields(item);
          const previewFields = itemFields.slice(0, 2);
          const links = getItemLinks(item);
          const media = getItemMedia(item);
          const hasDetails = Boolean(
            item?.description || item?.longDescription || itemFields.length ||
            getDynamicTimelineModel(item?.timeline) || media.length || links.length
          );

          return (
            <article className="public-panel public-dynamic-card" key={item?._id || item?.id || `${section?.slug || "section"}-${index}`}>
              {(item?.subtitle || item?.title || item?.name) && (
                <header className="public-dynamic-card-header">
                  {item?.subtitle && <span className="public-dynamic-subtitle public-readable-copy">{item.subtitle}</span>}
                  {(item?.title || item?.name) && <h3>{item?.title || item?.name}</h3>}
                </header>
              )}

              {(item?.shortDescription || item?.description) && (
                <p className="public-readable-copy public-dynamic-description">
                  {item?.shortDescription || item?.description}
                </p>
              )}

              {previewFields.length > 0 && (
                <div className="public-dynamic-fields public-dynamic-preview-fields">
                  {previewFields.map((field) => (
                    <DynamicField key={field?._id || field?.key} field={field} item={item} />
                  ))}
                </div>
              )}

              {hasDetails && (
                <div className="public-card-actions public-dynamic-card-actions">
                  <button
                    type="button"
                    className="public-view-details-button"
                    onClick={() => setSelectedItem(item)}
                    aria-label={`View details of ${item?.title || item?.name || section?.title || "item"}`}
                  >
                    <Eye size={16} /> View Details
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {selectedItem && createPortal(
        <div
          className="public-dynamic-detail-backdrop"
          role="presentation"
          onClick={closeDetails}
        >
          <div
            className="public-dynamic-detail-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="public-dynamic-detail-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="public-dynamic-detail-header">
              <div>
                <span className="public-section-eyebrow">{section?.title || "PORTFOLIO DETAILS"}</span>
                <h2 id="public-dynamic-detail-title">{selectedItem?.title || selectedItem?.name || "Details"}</h2>
                {selectedItem?.subtitle && <p>{selectedItem.subtitle}</p>}
              </div>
              <button type="button" className="public-dynamic-detail-close" onClick={closeDetails} aria-label="Close details">
                <X size={20} />
              </button>
            </div>

            <div className="public-dynamic-detail-content">
              {(selectedItem?.longDescription || selectedItem?.description || selectedItem?.shortDescription) && (
                <MarkdownDescription
                  className="public-detail-description public-readable-copy"
                  value={selectedItem?.longDescription || selectedItem?.description || selectedItem?.shortDescription}
                />
              )}

              {getItemFields(selectedItem).length > 0 && (
                <div className="public-dynamic-fields public-dynamic-full-fields">
                  {getItemFields(selectedItem).map((field) => (
                    <DynamicField key={field?._id || field?.key} field={field} item={selectedItem} />
                  ))}
                </div>
              )}

              <DynamicTimelineView timeline={selectedItem?.timeline} />

              {getItemMedia(selectedItem).length > 0 && (
                <div className="public-detail-media-section">
                  <h3>Documents & media</h3>
                  <MediaPreview items={getItemMedia(selectedItem)} className="public-detail-media public-dynamic-media" />
                </div>
              )}

              {getItemLinks(selectedItem).length > 0 && (
                <div className="public-detail-links public-dynamic-detail-links">
                  {getItemLinks(selectedItem).map((link, linkIndex) => {
                    const href = link?.url || link?.href;
                    if (!href) return null;
                    return (
                      <a key={link?._id || link?.id || `${href}-${linkIndex}`} className="public-detail-link" href={href} target="_blank" rel="noopener noreferrer">
                        {link?.label || link?.title || "Open link"} <ExternalLink size={14} />
                      </a>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </section>
  );
}

/* =========================================================
   PUBLIC HOME COMPONENT
========================================================= */

function PublicHome({
  profile = {},
  hero = {},
  projects = [],
  experiences = [],
  education = [],
  certifications = [],
  dynamicSections = [],
  socialLinks = {},
  publicResumeUrl = "",
}) {

  const [selectedDetail, setSelectedDetail] = useState(null);
  const [typedRole, setTypedRole] = useState("");
  const [activeSkill, setActiveSkill] = useState("");

  const isRestoringHistory = useRef(false);
  const selectedDetailRef = useRef(null);

  useEffect(() => {
    selectedDetailRef.current = selectedDetail;
  }, [selectedDetail]);

  /* -------------------------------------------------------
     DETAIL MODAL BROWSER HISTORY
     Opening a detail modal creates a history entry.
     Browser Back closes the modal instead of leaving
     the public portfolio page.
  ------------------------------------------------------- */
  const openDetail = useCallback((type, item) => {
    const currentUrl =
      window.location.pathname +
      window.location.search +
      window.location.hash;

    window.history.pushState(
      {
        ...(window.history.state || {}),
        publicDetailModal: true,
      },
      "",
      currentUrl
    );

    setSelectedDetail({ type, item });
  }, []);

  const closeDetail = useCallback(() => {
    if (window.history.state?.publicDetailModal) {
      window.history.back();
      return;
    }

    setSelectedDetail(null);
  }, []);

  useEffect(() => {
    const currentUrl =
      window.location.pathname +
      window.location.search +
      window.location.hash;

    if (!window.history.state?.publicHomeGuard) {
      window.history.pushState(
        {
          ...(window.history.state || {}),
          publicHomeGuard: true,
        },
        "",
        currentUrl
      );
    }

    const handlePopState = () => {
      // Ignore the popstate generated by history.forward()
      if (isRestoringHistory.current) {
        isRestoringHistory.current = false;
        return;
      }

      // Back from modal: close only the modal
      if (selectedDetailRef.current) {
        setSelectedDetail(null);
        return;
      }

      // Back from the first public page: remain on public page
      isRestoringHistory.current = true;
      window.history.forward();
    };

    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  /* -------------------------------------------------------
     PROFILE DATA
  ------------------------------------------------------- */

  const name = profile?.name || "";

  const headline = profile?.headline || "";

  const description =
    hero?.description ||
    profile?.shortBio ||
    "";

  /*
   * The complete animated headline comes only from the Profile API.
   * Keep separators and every role in the same string so the complete
   * headline is typed first, held on screen, and erased only afterwards.
   * Hero.animatedTitles is intentionally not used for this animation.
   */
  const animatedHeadline = String(headline || "").trim();

  useEffect(() => {
    let cancelled = false;
    let timer;
    let characterIndex = 0;

    const clearTimer = () => {
      if (timer) window.clearTimeout(timer);
    };

    if (!animatedHeadline) {
      setTypedRole("");
      return undefined;
    }

    const prefersReducedMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)"
    )?.matches;

    if (prefersReducedMotion) {
      setTypedRole(animatedHeadline);
      return undefined;
    }

    setTypedRole("");

    const typeNext = () => {
      if (cancelled) return;

      characterIndex += 1;
      setTypedRole(animatedHeadline.slice(0, characterIndex));

      if (characterIndex < animatedHeadline.length) {
        timer = window.setTimeout(typeNext, 65);
        return;
      }

      // Keep the entire completed headline visible before deleting it.
      timer = window.setTimeout(deleteNext, 1800);
    };

    const deleteNext = () => {
      if (cancelled) return;

      characterIndex = Math.max(0, characterIndex - 1);
      setTypedRole(animatedHeadline.slice(0, characterIndex));

      if (characterIndex > 0) {
        timer = window.setTimeout(deleteNext, 32);
        return;
      }

      // Small pause before typing the same complete Profile headline again.
      timer = window.setTimeout(() => {
        characterIndex = 0;
        typeNext();
      }, 450);
    };

    timer = window.setTimeout(typeNext, 250);

    return () => {
      cancelled = true;
      clearTimer();
    };
  }, [animatedHeadline]);

  const profilePhoto =
    profile?.profilePhoto?.url ||
    profile?.profilePhoto?.secureUrl ||
    profile?.photoUrl ||
    "";

  const links = useMemo(
    () => asArray(profile?.links).filter(visibleItem),
    [profile?.links]
  );

  const githubUrl =
    socialLinks?.github ||
    links.find(
      (link) => link?.type === "github"
    )?.url ||
    "";

  const linkedinUrl =
    socialLinks?.linkedin ||
    links.find(
      (link) => link?.type === "linkedin"
    )?.url ||
    "";

  const emailAddress =
    socialLinks?.email ||
    profile?.email ||
    "";

  const emailUrl =
    getGmailComposeUrl(emailAddress);

const rawResumeUrl =
  publicResumeUrl ||
  hero?.primaryCta?.url ||
  profile?.resume?.secure_url ||
  profile?.resume?.secureUrl ||
  profile?.resume?.url ||
  profile?.resumeUrl ||
  profile?.resumeUrl?.secure_url ||
  profile?.resumeUrl?.secureUrl ||
  "";

const resumeVersion =
  profile?.resume?.cacheVersion ||
  profile?.resume?.version ||
  profile?.resume?.updatedAt ||
  profile?.resume?.uploadedAt ||
  profile?.resume?.createdAt ||
  profile?.resume?.publicId ||
  profile?.resume?.secure_url ||
  profile?.resume?.secureUrl ||
  profile?.resume?.url ||
  profile?.updatedAt ||
  profile?.updated_at ||
  "";

const resumeUrl = appendCacheVersion(
  rawResumeUrl,
  resumeVersion
);

  const contactUrl =
    hero?.secondaryCta?.url ||
    emailUrl ||
    "#about";

  /* -------------------------------------------------------
     PUBLIC DATA
  ------------------------------------------------------- */

  const publicProjects = useMemo(
    () => asArray(projects)
      .filter(visibleItem)
      .sort((a, b) => toNumber(a?.displayOrder) - toNumber(b?.displayOrder)),
    [projects]
  );

  const publicExperiences = useMemo(
    () => asArray(experiences)
      .filter(visibleItem)
      .sort((a, b) => toNumber(a?.displayOrder) - toNumber(b?.displayOrder)),
    [experiences]
  );

  const publicEducation = useMemo(
    () => asArray(education)
      .filter(visibleItem)
      .sort((a, b) => toNumber(a?.displayOrder) - toNumber(b?.displayOrder)),
    [education]
  );

  const publicCertifications = useMemo(
    () => asArray(certifications)
      .filter(visibleItem)
      .sort((a, b) => toNumber(a?.displayOrder) - toNumber(b?.displayOrder)),
    [certifications]
  );

  const publicDynamicSections = useMemo(
    () => asArray(
      dynamicSections?.sections ||
      dynamicSections?.data?.sections ||
      dynamicSections?.data ||
      dynamicSections
    )
      .filter((section) =>
        section &&
        section.isActive !== false &&
        section.isVisible !== false &&
        section.visible !== false &&
        section.isPublished !== false &&
        section.published !== false
      )
      .sort((a, b) => toNumber(a?.displayOrder) - toNumber(b?.displayOrder)),
    [dynamicSections]
  );

  /* -------------------------------------------------------
     SKILLS
  ------------------------------------------------------- */

  const skills = useMemo(() => {
    const collectedSkills = [
      ...asArray(profile?.skills),
      ...asArray(hero?.animatedTitles)
        .filter((item) => item?.visible !== false)
        .map((item) => item?.text),
      ...publicProjects.flatMap((item) => asArray(item?.technologies)),
      ...publicExperiences.flatMap((item) => [
        ...asArray(item?.technologies),
        ...asArray(item?.skills),
      ]),
      ...publicCertifications.flatMap((item) => [
        ...asArray(item?.technologies),
        ...asArray(item?.skills),
      ]),
    ];

    const uniqueSkills = [];
    const seenSkills = new Set();

    collectedSkills.forEach((item) => {
      const skill =
        typeof item === "string"
          ? item
          : item?.name || item?.text || item?.title || item?.value || "";

      const skillParts = String(skill)
        .split(",")
        .map((part) => part.trim().replace(/\\s+/g, " "))
        .filter(Boolean);

      const uniqueParts = [];

      skillParts.forEach((part) => {
        const normalizedSkill = part.toLowerCase();

        if (seenSkills.has(normalizedSkill)) return;

        seenSkills.add(normalizedSkill);
        uniqueParts.push(part);
      });

      if (uniqueParts.length) {
        uniqueSkills.push(uniqueParts.join(", "));
      }
    });

    return uniqueSkills;
  }, [profile?.skills, hero?.animatedTitles, publicProjects, publicExperiences, publicCertifications]);

  /* =======================================================
     JSX
  ======================================================= */

  return (
    <main className="public-home">
      <div
        className="public-home-background"
        aria-hidden="true"
      >
        <motion.div
          className="public-home-orb public-home-orb-one"
          animate={{
            x: [0, 30, 0],
            y: [0, -20, 0],
            scale: [1, 1.08, 1],
          }}
          transition={{
            duration: 9,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />

        <motion.div
          className="public-home-orb public-home-orb-two"
          animate={{
            x: [0, -25, 0],
            y: [0, 25, 0],
            scale: [1, 1.12, 1],
          }}
          transition={{
            duration: 11,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />

        <div className="public-home-grid" />
      </div>

      {/* =================================================
          HERO
      ================================================= */}

      <section
        id="home"
        className="public-home-hero"
        aria-labelledby="public-home-title"
      >
        <div className="public-home-hero-container">
          <motion.div
            className="public-home-hero-content"
            initial={{
              opacity: 0,
              y: 30,
            }}
            animate={{
              opacity: 1,
              y: 0,
            }}
            transition={{
              duration: 0.8,
            }}
          >
            <div className="public-home-status">
              <span />

              Available for meaningful
              opportunities
            </div>

            <p className="public-home-kicker">
              Hello, I'm
            </p>

            <h1 id="public-home-title">
              {name || "Your Name"}
            </h1>

            {animatedHeadline && (
              <div
                className="public-home-role public-readable-copy"
                aria-label={animatedHeadline}
              >
                &gt;{" "}
                <span aria-hidden="true">{typedRole}</span>
                <span className="public-home-cursor" aria-hidden="true">
                  _
                </span>
              </div>
            )}

            {description && (
              <p className="public-home-description public-readable-copy">
                {description}
              </p>
            )}



            <div className="public-home-actions">
              {hero?.primaryCta?.visible !== false &&
                resumeUrl && (
                  <a
                    className="public-home-primary-button"
                    href={resumeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {hero?.primaryCta?.label ||
                      "View Resume"}

                   <Download size={18} />
                  </a>
                )}

              {hero?.secondaryCta?.visible !==
                false && (
                <a
                  className="public-home-secondary-button"
                  href={contactUrl}
                  target={
                    contactUrl.startsWith("http")
                      ? "_blank"
                      : undefined
                  }
                  rel={
                    contactUrl.startsWith("http")
                      ? "noopener noreferrer"
                      : undefined
                  }
                >
                  {hero?.secondaryCta?.label ||
                    "Get In Touch"}

                  <Mail size={17} />
                </a>
              )}

              {!resumeUrl &&
                hero?.secondaryCta?.visible ===
                  false && (
                  <a
                    className="public-home-primary-button"
                    href="#projects"
                  >
                    Explore Work

                    <ArrowRight size={18} />
                  </a>
                )}
            </div>

            {hero?.showSocialLinks !== false &&
              (githubUrl ||
                linkedinUrl ||
                emailUrl) && (
                <div className="public-home-socials">
                  {githubUrl && (
                    <a
                      href={githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="GitHub"
                    >
                      <FaGithub size={18} />
                    </a>
                  )}

                  {linkedinUrl && (
                    <a
                      href={linkedinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="LinkedIn"
                    >
                      <FaLinkedin size={18} />
                    </a>
                  )}

                  {emailUrl && (
                    <a
                      href={emailUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Email"
                    >
                      <Mail size={18} />
                    </a>
                  )}
                </div>
              )}
          </motion.div>

          <motion.div
            className="public-home-visual"
            initial={{
              opacity: 0,
              scale: 0.92,
              x: 30,
            }}
            animate={{
              opacity: 1,
              scale: 1,
              x: 0,
            }}
            transition={{
              duration: 0.9,
              delay: 0.15,
            }}
          >
            <div className="public-home-profile-frame">
              <div className="public-home-profile-glow" />

              <div className="public-home-profile-card">
                {hero?.showProfilePhoto !== false &&
                profilePhoto ? (
                  <motion.img
                    src={profilePhoto}
                    alt={`${name || "Profile"} profile`}
                    className="public-home-profile-image"
                    loading="eager"
                    fetchPriority="high"
                    decoding="async"
                    animate={{ y: [0, -5, 0], scale: [1, 1.012, 1] }}
                    transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
                  />
                ) : (
                  <div className="public-home-profile-placeholder">
                    <Sparkles size={30} />
                  </div>
                )}

                <div className="public-home-profile-footer">
                  <div className="public-home-profile-line">
                    <span />
                    <span />
                    <span />
                  </div>

                  <div className="public-home-profile-code">
                    <span>01</span>
                    <span>BUILD</span>
                  </div>
                </div>
              </div>

              <motion.div
                className="public-home-floating-card public-home-floating-card-top"
                animate={{
                  y: [0, -8, 0],
                  rotate: [0, 1.5, 0],
                }}
                transition={{
                  duration: 5,
                  repeat: Infinity,
                }}
              >
                <span className="public-home-floating-dot" />

                <span>CREATE</span>
              </motion.div>

              <motion.div
                className="public-home-floating-card public-home-floating-card-bottom"
                animate={{
                  y: [0, 8, 0],
                  rotate: [0, -1.5, 0],
                }}
                transition={{
                  duration: 6,
                  repeat: Infinity,
                }}
              >
                <span>DEVELOP</span>

                <ArrowDown size={14} />
              </motion.div>
            </div>
          </motion.div>
        </div>

        <a
          href="#about"
          className="public-home-scroll-indicator"
        >
          <span>Scroll to explore</span>

          <ArrowDown size={15} />
        </a>
      </section>

      {/* =================================================
          SKILLS
      ================================================= */}

      <section
        id="skills"
        className="public-section"
      >
        <SectionHeading
          eyebrow="01 / SKILLS"
          title="My Technical Toolkit"
          description="Languages, frameworks, databases and tools I use to turn ideas into working products."
        />

        <div className="public-skill-list">
          {skills.length ? (
            skills.map((skill) => (
              <button
                type="button"
                className={`public-skill-pill${activeSkill === skill ? " is-active" : ""}`}
                key={skill}
                aria-pressed={activeSkill === skill}
                onClick={() => setActiveSkill((current) => current === skill ? "" : skill)}
              >
                {skill}
              </button>
            ))
          ) : (
            <div className="public-empty">
              Skills will appear here from your
              published records.
            </div>
          )}
        </div>
      </section>

      {/* =================================================
          PROJECTS
      ================================================= */}

      <section
        id="projects"
        className="public-section"
      >
        <SectionHeading
          eyebrow="02 / PROJECTS"
          title="Selected work"
          description="Real-world applications built with modern technologies."
        />

        <div className="public-card-grid">
          {publicProjects.length ? (
            publicProjects.map((project) => {
              return (
                <article
                  className="public-panel public-project-card"
                  key={
                    project?._id ||
                    project?.id ||
                    project?.title
                  }
                >
                  <div className="public-card-topline">
                    <span>
                      {project?.category ||
                        project?.projectType ||
                        "Project"}
                    </span>

                    <span>
                      {project?.status ? (
                        <>
                          <span style={{ fontSize: "1.3em", fontWeight: "inherit", lineHeight: 1 }}>
                            {String(project.status).charAt(0)}
                          </span>
                          {String(project.status).slice(1)}
                        </>
                      ) : ""}
                    </span>
                  </div>

                  <h3>{project?.title}</h3>

                  <p>
                    {project?.shortDescription ||
                      project?.fullDescription ||
                      ""}
                  </p>

                  {project?.role && (
                    <div className="public-card-role">
                      Role: {project.role}
                    </div>
                  )}

                  <div className="public-tag-list">
                    {asArray(
                      project?.technologies
                    ).map((tech) => (
                      <span key={tech}>
                        {tech}
                      </span>
                    ))}
                  </div>

                  <div className="public-card-actions">
                    <button
                      type="button"
                      className="public-view-details-button"
                      onClick={() => openDetail("project", project)}
                    >
                      <Eye size={16} /> View details
                    </button>
                    {project?.liveDemoUrl && (
                      <a
                        className="public-view-details-button"
                        href={project.liveDemoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Live Demo <ExternalLink size={14} />
                      </a>
                    )}
                  </div>


                </article>
              );
            })
          ) : (
            <div className="public-empty">
              No published projects yet.
            </div>
          )}
        </div>
      </section>

      {/* =================================================
          EXPERIENCE
      ================================================= */}

      <section
        id="experience"
        className="public-section"
      >
        <SectionHeading
          eyebrow="03 / EXPERIENCE"
          title="Professional Experience"
          description="My professional journey, internships, and hands-on experience in software development."
        />

        <div className="public-timeline">
          {publicExperiences.length ? (
            publicExperiences.map((item) => {
              const timelineEntries = getTimelineEntries(item);

              return (
                <article
                  className="public-panel public-timeline-item"
                  key={
                    item?._id ||
                    item?.id ||
                    item?.companyName
                  }
                >
                  <div className="public-timeline-marker" />

                  <div>
                    <div className="public-card-topline">
                      <span>
                        {dateRange(
                          item?.startDate,
                          item?.endDate,
                          item?.currentlyWorking
                        )}
                      </span>

                      <span>
                        {item?.workMode || ""}
                      </span>
                    </div>

                    <h3>{item?.role}</h3>

                    <h4>
                      {item?.companyName}
                    </h4>

                    {item?.description && (
                      <MarkdownDescription
                        className="public-readable-copy"
                        value={item.description}
                      />
                    )}

                    <ExperienceTimelineView item={item} entries={timelineEntries} />

                    <div className="public-tag-list">
                      {[
                        ...asArray(
                          item?.technologies
                        ),
                        ...asArray(item?.skills),
                      ].map((tag, index) => (
                        <span
                          key={`${tag}-${index}`}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>

                    <div className="public-card-actions">
                      <button
                        type="button"
                        className="public-view-details-button"
                        onClick={() => openDetail("experience", item)}
                      >
                        <Eye size={16} /> View experience
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          ) : (
            <div className="public-empty">
              No published experience yet.
            </div>
          )}
        </div>
      </section>

      {/* =================================================
          EDUCATION
      ================================================= */}

      <section
        id="education"
        className="public-section"
      >
        <SectionHeading
          eyebrow="04 / EDUCATION"
          title="Academic journey"
          description="Education records marked visible in the admin CMS."
        />

        <div className="public-card-grid">
          {publicEducation.length ? (
            publicEducation.map((item) => {
              return (
                <article
                  className="public-panel public-education-card"
                  key={
                    item?._id ||
                    item?.id ||
                    item?.degreeName
                  }
                >
                  <div className="public-card-topline">
                    <span>
                      {item?.educationLevel ||
                        "Education"}
                    </span>

                    <span>
                      {dateRange(
                        item?.startDate,
                        item?.endDate,
                        item?.currentlyStudying
                      )}
                    </span>
                  </div>

                  <h3>{item?.degreeName}</h3>

                  <h4>
                    {item?.institutionName}
                  </h4>

                  {item?.fieldOfStudy && (
                    <p>{item.fieldOfStudy}</p>
                  )}

                  {item?.boardOrUniversity && (
                    <p>
                      {item.boardOrUniversity}
                    </p>
                  )}

                  {item?.grade && (
                    <strong>
                      Grade: {item.grade}
                    </strong>
                  )}

                  {item?.cgpa !== null &&
                    item?.cgpa !== undefined && (
                      <strong>
                        CGPA: {item.cgpa}
                      </strong>
                    )}

                  {item?.description && (
                    <p>{item.description}</p>
                  )}

                  <div className="public-card-actions">
                    <button
                      type="button"
                      className="public-view-details-button"
                      onClick={() => openDetail("education", item)}
                    >
                      <Eye size={16} /> View education
                    </button>
                  </div>
                </article>
              );
            })
          ) : (
            <div className="public-empty">
              No published education records yet.
            </div>
          )}
        </div>
      </section>

      {/* =================================================
          CERTIFICATIONS
      ================================================= */}

      <section
        id="certifications"
        className="public-section"
      >
        <SectionHeading
          eyebrow="05 / CERTIFICATIONS"
          title="Professional Certifications"
          description=
"Professional certifications showcasing my skills and expertise."
        />

        <div className="public-card-grid">
          {publicCertifications.length ? (
            publicCertifications.map((item) => {
              return (
                <article
                  className="public-panel public-certification-card"
                  key={
                    item?._id ||
                    item?.id ||
                    item?.certificateName
                  }
                >
                  <div className="public-card-topline">
                    <span>
                      {item?.issuingOrganization ||
                        "Certification"}
                    </span>

                    <span>
                      {formatDate(
                        item?.issueDate
                      )}
                    </span>
                  </div>

                  <h3>
                    {item?.certificateName}
                  </h3>

                  <p>
                    {item?.description || ""}
                  </p>

                  {item?.credentialId && (
                    <p className="public-muted">
                      Credential ID:{" "}
                      {item.credentialId}
                    </p>
                  )}

                  <div className="public-tag-list">
                    {[
                      ...asArray(
                        item?.technologies
                      ),
                      ...asArray(item?.skills),
                    ].map((tag, index) => (
                      <span
                        key={`${tag}-${index}`}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  <div className="public-card-actions">
                    <button
                      type="button"
                      className="public-view-details-button"
                      onClick={() => openDetail("certification", item)}
                    >
                      <Eye size={16} /> View certification
                    </button>
                  </div>
                </article>
              );
            })
          ) : (
            <div className="public-empty">
              No published certifications yet.
            </div>
          )}
        </div>
      </section>

      {/* =================================================
          ADMIN DYNAMIC SECTIONS
      ================================================= */}

      {publicDynamicSections.length > 0 && (
        <section id="dynamic" className="public-section public-dynamic-root">
          <SectionHeading eyebrow="06 / ADDITIONAL HIGHLIGHTS" title="Beyond the Resume" description="A space for my additional learning, achievements and experiences across different fields." />
          <div className="public-dynamic-groups">
            {publicDynamicSections.map((section) => (
              <DynamicSectionBlock key={section?._id || section?.id || section?.slug} section={section} />
            ))}
          </div>
        </section>
      )}

      <DetailsModal
        detail={selectedDetail}
        onClose={closeDetail}
      />

      {/* =================================================
          ABOUT
      ================================================= */}

      <section
        id="about"
        className="public-section public-about-section"
      >
        <SectionHeading
          eyebrow="ABOUT / PROFILE"
          title="A little about me"
          description="A quick introduction, directly from the profile managed in the admin panel."
        />

        <div className="public-about-grid">
          <div className="public-panel public-about-copy">
            <p>
              {profile?.shortBio ||
                description ||
                "Profile information will appear here once it is published from the admin dashboard."}
            </p>

           {profile?.location && (
  <span className="public-meta">
    <MapPin size={15} />

    {profile.location}
  </span>
)}

{profile?.currentAddress && (
  <span className="public-meta">
    <MapPin size={15} />

    <strong>Current Address:</strong>

    <span className="public-meta-value">
      {profile.currentAddress}
    </span>
  </span>
)}

{profile?.permanentAddress && (
  <span className="public-meta">
    <MapPin size={15} />

    <strong>Permanent Address:</strong>

    <span className="public-meta-value">
      {profile.permanentAddress}
    </span>
  </span>
)}
          </div>

          <div className="public-panel public-facts">
            <div>
              <span>Name</span>

              <strong>{name || "—"}</strong>
            </div>

            <div>
              <span>Headline</span>

              <strong>{headline || "—"}</strong>
            </div>

            <div>
              <span>Email</span>

              <strong>
                {profile?.email || "—"}
              </strong>
            </div>

            <div>
              <span>Phone</span>

              <strong>
                {profile?.phone || "—"}
              </strong>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================
          FOOTER
      ================================================= */}

      <footer className="public-footer">
        <span>
          © {new Date().getFullYear()}{" "}
          {name || "Portfolio"}
        </span>

        <span>
          Built with purpose · Managed through
          Admin CMS
        </span>
      </footer>
    </main>
  );
}



export default PublicHome;