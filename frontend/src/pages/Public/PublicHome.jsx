import { useState, useEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";

import {
  ArrowDown,
  ArrowRight,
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
        const url = getDocumentUrl(item);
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

function DetailRow({ label, value }) {
  const formatted = renderValue(value);

  if (!formatted) return null;

  return (
    <div className="public-detail-row">
      <span>{label}</span>
      <strong>{formatted}</strong>
    </div>
  );
}

function DetailsModal({ detail, onClose }) {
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
              <div className="public-detail-description">
                {item?.fullDescription || item?.description || item?.shortDescription}
              </div>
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
              <DetailRow label="Work mode" value={item?.workMode} />
              <DetailRow label="Technologies" value={item?.technologies} />
              <DetailRow label="Skills" value={item?.skills} />
              <div className="public-detail-description">
                {item?.description}
              </div>
            </>
          )}

          {type === "education" && (
            <>
              <DetailRow label="Education level" value={item?.educationLevel} />
              <DetailRow label="Field of study" value={item?.fieldOfStudy} />
              <DetailRow label="Board / University" value={item?.boardOrUniversity} />
              <DetailRow label="Duration" value={dateRange(item?.startDate, item?.endDate, item?.currentlyStudying)} />
              <DetailRow label="Grade" value={item?.grade} />
              <DetailRow label="CGPA" value={item?.cgpa} />
              <div className="public-detail-description">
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
              <div className="public-detail-description">
                {item?.description}
              </div>
              {item?.credentialUrl && (
                <a
                  className="public-detail-link"
                  href={item.credentialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Verify credential <ExternalLink size={14} />
                </a>
              )}
            </>
          )}

          {media.length > 0 && (
            <div className="public-detail-media-section">
              <h3>Documents & media</h3>
              <MediaPreview
                items={media}
                className="public-detail-media"
              />
            </div>
          )}

          {type === "project" && (
            <div className="public-detail-links">
              {item?.githubUrl && (
                <a href={item.githubUrl} target="_blank" rel="noopener noreferrer">
                  GitHub <ExternalLink size={14} />
                </a>
              )}
              {item?.liveDemoUrl && (
                <a href={item.liveDemoUrl} target="_blank" rel="noopener noreferrer">
                  Live Demo <ExternalLink size={14} />
                </a>
              )}
              {asArray(item?.links).filter(visibleItem).map((link, index) => (
                <a
                  key={link?._id || link?.id || link?.url || index}
                  href={link?.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {link?.label || "Open link"} <ExternalLink size={14} />
                </a>
              ))}
            </div>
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
  const values = item?.values || item?.fieldValues || {};
  return values?.[field?.key] ?? item?.[field?.key] ?? "";
};

const displayDynamicValue = (value) => {
  if (value === null || value === undefined || value === "") return null;
  if (Array.isArray(value)) return value.map((entry) =>
    typeof entry === "object" ? entry?.label || entry?.name || entry?.value || "" : entry
  ).filter(Boolean).join(", ");
  if (typeof value === "object") return value?.label || value?.name || value?.value || "";
  return String(value);
};

function DynamicField({ field, item }) {
  const value = getDynamicValue(item, field);
  const type = String(field?.type || "text").toLowerCase();

  if (["image", "file", "document", "media"].includes(type)) {
    const files = asArray(value).length ? asArray(value) : value ? [value] : [];
    const usable = files.filter((file) => getDocumentUrl(file) || typeof file === "string");
    if (!usable.length) return null;
    return (
      <div className="public-dynamic-field public-dynamic-field-media">
        <span>{field?.label || "Media"}</span>
        <MediaPreview
          items={usable.map((file) => typeof file === "string" ? { url: file, name: field?.label } : file)}
          className="public-dynamic-media"
        />
      </div>
    );
  }

  if (type === "url" || type === "link") {
    const url = typeof value === "string" ? value : value?.url;
    if (!url) return null;
    return (
      <div className="public-dynamic-field">
        <span>{field?.label || "Link"}</span>
        <a href={url} target="_blank" rel="noopener noreferrer">
          {value?.label || url} <ExternalLink size={14} />
        </a>
      </div>
    );
  }

  const formatted = displayDynamicValue(value);
  if (!formatted) return null;
  return (
    <div className="public-dynamic-field">
      <span>{field?.label || field?.key}</span>
      <strong>{formatted}</strong>
    </div>
  );
}

function DynamicSectionBlock({ section }) {
  const items = asArray(section?.items)
    .filter(visibleItem)
    .sort((a, b) => toNumber(a?.displayOrder) - toNumber(b?.displayOrder));
  const fields = asArray(section?.fields)
    .filter((field) => field?.isVisible !== false && field?.visible !== false)
    .sort((a, b) => toNumber(a?.displayOrder) - toNumber(b?.displayOrder));

  if (!items.length) return null;

  return (
    <section
      id={`dynamic-${section?.slug || section?._id || section?.id}`}
      className="public-section public-dynamic-section"
      data-section-id={section?._id || section?.id || section?.slug}
    >
      <SectionHeading
        eyebrow={section?.eyebrow || "PORTFOLIO / MORE"}
        title={section?.title || "More"}
        description={section?.subtitle || section?.description}
      />
      <div className="public-card-grid public-dynamic-grid">
        {items.map((item, index) => {
          const media = getMediaItems(item, ["media", "images", "documents", "files", "attachments"]);
          const links = asArray(item?.links).filter(visibleItem);
          const timeline = item?.timeline;
          const timelineEntries = asArray(timeline?.items || timeline?.entries || timeline);
          return (
            <article
              className="public-panel public-dynamic-card"
              key={item?._id || item?.id || `${section?.slug || "section"}-${index}`}
            >
              {item?.subtitle && <span className="public-dynamic-subtitle">{item.subtitle}</span>}
              <h3>{item?.title || item?.name || `Item ${index + 1}`}</h3>
              {item?.description && <p>{item.description}</p>}

              {fields.length > 0 && (
                <div className="public-dynamic-fields">
                  {fields.map((field) => (
                    <DynamicField
                      key={field?._id || field?.key}
                      field={field}
                      item={item}
                    />
                  ))}
                </div>
              )}

              {timelineEntries.length > 0 && (
                <div className="public-dynamic-timeline">
                  {timelineEntries.map((entry, entryIndex) => (
                    <div className="public-dynamic-timeline-entry" key={entry?._id || entry?.id || entryIndex}>
                      <strong>{entry?.label || entry?.title || entry?.status || `Step ${entryIndex + 1}`}</strong>
                      {(entry?.startDate || entry?.endDate || entry?.date) && (
                        <span>{dateRange(entry?.startDate || entry?.date, entry?.endDate, entry?.isCurrent)}</span>
                      )}
                      {entry?.description && <p>{entry.description}</p>}
                      {Number.isFinite(Number(entry?.progress)) && entry?.progress !== "" && (
                        <div className="public-dynamic-progress">
                          <span style={{ width: `${Math.max(0, Math.min(100, Number(entry.progress)))}%` }} />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {media.length > 0 && (
                <MediaPreview items={media} className="public-dynamic-media" />
              )}

              {links.length > 0 && (
                <div className="public-card-actions public-dynamic-links">
                  {links.map((link, linkIndex) => {
                    const href = link?.url || link?.href;
                    if (!href) return null;
                    return (
                      <a key={link?._id || link?.id || `${href}-${linkIndex}`} href={href} target="_blank" rel="noopener noreferrer">
                        {link?.label || link?.title || "Open link"} <ExternalLink size={14} />
                      </a>
                    );
                  })}
                </div>
              )}
            </article>
          );
        })}
      </div>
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
  const [roleIndex, setRoleIndex] = useState(0);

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

  const roles = asArray(
    hero?.animatedTitles
  )
    .filter(visibleItem)
    .sort(
      (a, b) =>
        toNumber(a?.displayOrder) -
        toNumber(b?.displayOrder)
    )
    .map((item) => item?.text)
    .filter(Boolean);

  const roleTitles = roles.length ? roles : [headline || "Full Stack Developer"];

  useEffect(() => {
    let cancelled = false;
    let timer;
    let characterIndex = 0;
    const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (prefersReducedMotion) {
      setTypedRole(roleTitles[roleIndex % roleTitles.length] || "Full Stack Developer");
      return undefined;
    }
    const currentRole = roleTitles[roleIndex % roleTitles.length] || "Full Stack Developer";
    setTypedRole("");
    const typeNext = () => {
      if (cancelled) return;
      characterIndex += 1;
      setTypedRole(currentRole.slice(0, characterIndex));
      if (characterIndex < currentRole.length) {
        timer = window.setTimeout(typeNext, 75);
      } else {
        timer = window.setTimeout(() => {
          if (!cancelled) setRoleIndex((index) => (index + 1) % roleTitles.length);
        }, 1700);
      }
    };
    timer = window.setTimeout(typeNext, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [roleIndex, roleTitles.join("|")]);

  const profilePhoto =
    profile?.profilePhoto?.url ||
    profile?.profilePhoto?.secureUrl ||
    profile?.photoUrl ||
    "";

  const links = asArray(
    profile?.links
  ).filter(visibleItem);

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

const resumeUrl =
  publicResumeUrl ||
  hero?.primaryCta?.url ||
  profile?.resume?.secure_url ||
  profile?.resume?.secureUrl ||
  profile?.resume?.url ||
  profile?.resumeUrl ||
  profile?.resumeUrl?.secure_url ||
  profile?.resumeUrl?.secureUrl ||
  "";

  const contactUrl =
    hero?.secondaryCta?.url ||
    emailUrl ||
    "#about";

  /* -------------------------------------------------------
     PUBLIC DATA
  ------------------------------------------------------- */

  const publicProjects = asArray(projects)
    .filter(visibleItem)
    .sort(
      (a, b) =>
        toNumber(a?.displayOrder) -
        toNumber(b?.displayOrder)
    );

  const publicExperiences = asArray(
    experiences
  )
    .filter(visibleItem)
    .sort(
      (a, b) =>
        toNumber(a?.displayOrder) -
        toNumber(b?.displayOrder)
    );

  const publicEducation = asArray(
    education
  )
    .filter(visibleItem)
    .sort(
      (a, b) =>
        toNumber(a?.displayOrder) -
        toNumber(b?.displayOrder)
    );

  const publicCertifications = asArray(
    certifications
  )
    .filter(visibleItem)
    .sort(
      (a, b) =>
        toNumber(a?.displayOrder) -
        toNumber(b?.displayOrder)
    );

  /* -------------------------------------------------------
     SKILLS
  ------------------------------------------------------- */

  const skills = [
    ...new Set(
      [
        ...publicProjects.flatMap((item) =>
          asArray(item?.technologies)
        ),

        ...publicExperiences.flatMap((item) => [
          ...asArray(item?.technologies),
          ...asArray(item?.skills),
        ]),

        ...publicCertifications.flatMap(
          (item) => [
            ...asArray(item?.technologies),
            ...asArray(item?.skills),
          ]
        ),
      ].filter(Boolean)
    ),
  ];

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

            <div className="public-home-role">
              &gt;{" "}
              {typedRole || roleTitles[roleIndex % roleTitles.length]}

              <span className="public-home-cursor">
                _
              </span>
            </div>

            {description && (
              <p className="public-home-description">
                {description}
              </p>
            )}

            {roles.length > 0 && (
              <div className="public-home-exploring">
                <span>EXPLORING</span>

                {roles
                  .slice(0, 4)
                  .map((role) => (
                    <span
                      className="public-home-chip"
                      key={role}
                    >
                      {role}
                    </span>
                  ))}
              </div>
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

                    <ArrowRight size={18} />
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
                  <img
                    src={profilePhoto}
                    alt={`${name || "Profile"} profile`}
                    className="public-home-profile-image"
                  />
                ) : (
                  <div className="public-home-profile-placeholder">
                    <Sparkles size={30} />
                  </div>
                )}

                <div className="public-home-profile-overlay">
                  <span>PERSONAL CAREER</span>

                  <strong>
                    {roles[0] ||
                      headline ||
                      "BUILD / CREATE"}
                  </strong>
                </div>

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
          title="Tools I work with"
          description="Technologies collected from published projects, experience and certifications."
        />

        <div className="public-skill-list">
          {skills.length ? (
            skills.map((skill) => (
              <span
                className="public-skill-pill"
                key={skill}
              >
                {skill}
              </span>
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
          description="Projects published through the admin CMS."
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
                      {project?.status || ""}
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
          title="Where I have learned"
          description="Professional experience and practical learning published from the admin panel."
        />

        <div className="public-timeline">
          {publicExperiences.length ? (
            publicExperiences.map((item) => {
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

                    <p>
                      {item?.description || ""}
                    </p>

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
          title="Continuous learning"
          description="Certificates published and marked visible by the administrator."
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

      {asArray(dynamicSections?.sections || dynamicSections?.data || dynamicSections)
        .filter((section) => section && section.isActive !== false && section.isVisible !== false && section.visible !== false)
        .sort((a, b) => toNumber(a?.displayOrder) - toNumber(b?.displayOrder))
        .map((section) => (
          <DynamicSectionBlock
            key={section?._id || section?.id || section?.slug}
            section={section}
          />
        ))}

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