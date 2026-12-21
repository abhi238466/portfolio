const Profile = require("../models/Profile");
const mongoose = require("mongoose");

/*
|--------------------------------------------------------------------------
| PROFILE SERVICE
|--------------------------------------------------------------------------
|
| Business logic for the single portfolio profile record.
|
| Responsibilities:
| - Get profile
| - Create profile
| - Update profile
| - Manage professional links
| - Manage visibility
| - Store profile photo metadata
| - Store resume metadata
| - Manage active status
| - Delete profile
| - Sanitize public profile response
|
| Important:
| - Authentication belongs to middleware.
| - HTTP handling belongs to controller.
| - Cloudinary upload/delete belongs to cloudinaryService.
| - This service stores only cloud-file metadata/reference.
|
*/

/*
|--------------------------------------------------------------------------
| DEFAULT PROFILE DATA
|--------------------------------------------------------------------------
*/

const DEFAULT_PROFILE_DATA = {
  name: "",
  headline: "",
  shortBio: "",

  profilePhoto: null,

  email: "",
  phone: "",
  currentAddress: "",
  permanentAddress: "",

  links: [],

  resume: null,

  visibility: {
    email: true,
    phone: true,
    currentAddress: false,
    permanentAddress: false,
  },

  isActive: true,
};

/*
|--------------------------------------------------------------------------
| CONSTANTS
|--------------------------------------------------------------------------
*/

const ALLOWED_LINK_TYPES = [
  "github",
  "linkedin",
  "email",
  "website",
  "other",
];

const ALLOWED_RESUME_MIME_TYPE =
  "application/pdf";

/*
|--------------------------------------------------------------------------
| STRING NORMALIZATION
|--------------------------------------------------------------------------
*/

const isPlainObject = (
  value
) => {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
};

const normalizeString = (
  value,
  defaultValue = ""
) => {
  if (
    value === undefined ||
    value === null
  ) {
    return defaultValue;
  }

  if (typeof value !== "string") {
    throw new Error(
      "Text values must be provided as strings."
    );
  }

  return value.trim();
};

/*
|--------------------------------------------------------------------------
| EMAIL NORMALIZATION
|--------------------------------------------------------------------------
*/

const normalizeEmail = (
  value
) => {
  const email =
    normalizeString(value);

  return email
    ? email.toLowerCase()
    : "";
};

/*
|--------------------------------------------------------------------------
| EMAIL VALIDATION
|--------------------------------------------------------------------------
*/

const isValidEmail = (
  email
) => {
  if (!email) {
    return true;
  }

  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
    email
  );
};

/*
|--------------------------------------------------------------------------
| HTTP URL VALIDATION
|--------------------------------------------------------------------------
*/

const isValidHttpUrl = (
  value
) => {
  try {
    const url =
      new URL(value);

    return (
      (url.protocol === "http:" ||
        url.protocol === "https:") &&
      Boolean(url.hostname) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
};

/*
|--------------------------------------------------------------------------
| LINK TYPE VALIDATION
|--------------------------------------------------------------------------
*/

const isValidLinkType = (
  type
) => {
  return ALLOWED_LINK_TYPES.includes(
    type
  );
};

/*
|--------------------------------------------------------------------------
| PROFESSIONAL LINK URL VALIDATION
|--------------------------------------------------------------------------
*/

const isValidProfessionalLinkUrl = (
  value,
  type
) => {
  if (isValidHttpUrl(value)) {
    return true;
  }

  if (type !== "email") {
    return false;
  }

  const email = value
    .toLowerCase()
    .startsWith("mailto:")
    ? value.slice(7).split("?")[0]
    : value;

  return Boolean(email) && isValidEmail(email);
};

/*
|--------------------------------------------------------------------------
| LINK NORMALIZATION
|--------------------------------------------------------------------------
*/

const normalizeLink = (
  link,
  index = 0,
  allowId = true
) => {
  if (!isPlainObject(link)) {
    throw new Error(
      "Invalid professional link data."
    );
  }

  const label =
    normalizeString(
      link.label
    );

  const url =
    normalizeString(
      link.url
    );

  const type =
    normalizeString(
      link.type,
      "other"
    ).toLowerCase();

  if (!label) {
    throw new Error(
      "Professional link name is required."
    );
  }

  if (label.length > 60) {
    throw new Error(
      "Professional link name cannot exceed 60 characters."
    );
  }

  if (!url) {
    throw new Error(
      `URL is required for professional link "${label}".`
    );
  }

  if (url.length > 500) {
    throw new Error(
      `URL for "${label}" cannot exceed 500 characters.`
    );
  }

  if (!isValidLinkType(type)) {
    throw new Error(
      `Invalid professional link type for "${label}".`
    );
  }

  if (!isValidProfessionalLinkUrl(url, type)) {
    throw new Error(
      type === "email"
        ? `Please provide a valid email address, mailto link, or HTTP/HTTPS URL for "${label}".`
        : `Please provide a valid HTTP or HTTPS URL for "${label}".`
    );
  }

  if (
    link.visible !== undefined &&
    typeof link.visible !== "boolean"
  ) {
    throw new Error(
      `Visibility for "${label}" must be true or false.`
    );
  }

  let linkId;

  if (
    link._id !== undefined &&
    link._id !== null &&
    link._id !== ""
  ) {
    if (!allowId) {
      throw new Error(
        "A new professional link cannot include an existing link ID."
      );
    }

    linkId = String(link._id);

    if (!mongoose.Types.ObjectId.isValid(linkId)) {
      throw new Error(
        `Invalid professional link ID for "${label}".`
      );
    }
  }

  let displayOrder = index;

  if (link.displayOrder !== undefined) {
    if (
      !Number.isSafeInteger(link.displayOrder) ||
      link.displayOrder < 0
    ) {
      throw new Error(
        `Display order for "${label}" must be a non-negative integer.`
      );
    }

    displayOrder = link.displayOrder;
  }

  return {
    ...(linkId ? { _id: linkId } : {}),
    label,
    url,
    type,
    visible:
      typeof link.visible === "boolean"
        ? link.visible
        : true,
    displayOrder,
  };
};

/*
|--------------------------------------------------------------------------
| LINKS NORMALIZATION
|--------------------------------------------------------------------------
*/

const normalizeLinks = (
  links
) => {
  if (!Array.isArray(links)) {
    throw new Error(
      "Professional links must be provided as an array."
    );
  }

  const normalizedLinks =
    links.map(
      (
        link,
        index
      ) =>
        normalizeLink(
          link,
          index
        )
    );

  const linkIds = new Set();

  normalizedLinks.forEach(
    (link) => {
      if (!link._id) {
        return;
      }

      if (linkIds.has(link._id)) {
        throw new Error(
          "Professional link IDs must be unique."
        );
      }

      linkIds.add(link._id);
    }
  );

  return normalizedLinks;
};

/*
|--------------------------------------------------------------------------
| VISIBILITY NORMALIZATION
|--------------------------------------------------------------------------
*/

const normalizeVisibility = (
  visibility = {},
  fallback = DEFAULT_PROFILE_DATA.visibility
) => {
  if (!isPlainObject(visibility)) {
    throw new Error(
      "Visibility settings must be provided as an object."
    );
  }

  const normalizedVisibility = {};

  Object.keys(
    DEFAULT_PROFILE_DATA.visibility
  ).forEach(
    (field) => {
      const value = visibility[field];

      if (value === undefined) {
        normalizedVisibility[field] =
          fallback[field];

        return;
      }

      if (typeof value !== "boolean") {
        throw new Error(
          `Visibility setting "${field}" must be true or false.`
        );
      }

      normalizedVisibility[field] = value;
    }
  );

  return normalizedVisibility;
};

/*
|--------------------------------------------------------------------------
| PROFILE DATA VALIDATION
|--------------------------------------------------------------------------
*/

const validateProfileData = (
  data
) => {
  if (!data) {
    throw new Error(
      "Profile data is required."
    );
  }

  const name =
    normalizeString(
      data.name
    );

  if (!name) {
    throw new Error(
      "Profile name is required."
    );
  }

  if (name.length > 100) {
    throw new Error(
      "Profile name cannot exceed 100 characters."
    );
  }

  const headline =
    normalizeString(
      data.headline
    );

  if (headline.length > 160) {
    throw new Error(
      "Professional headline cannot exceed 160 characters."
    );
  }

  const shortBio =
    normalizeString(
      data.shortBio
    );

  if (shortBio.length > 600) {
    throw new Error(
      "Short professional bio cannot exceed 600 characters."
    );
  }

  const email =
    normalizeEmail(
      data.email
    );

  if (!isValidEmail(email)) {
    throw new Error(
      "Please provide a valid email address."
    );
  }

  const phone =
    normalizeString(
      data.phone
    );

  if (phone.length > 30) {
    throw new Error(
      "Phone number cannot exceed 30 characters."
    );
  }

  const currentAddress =
    normalizeString(
      data.currentAddress
    );

  if (
    currentAddress.length >
    300
  ) {
    throw new Error(
      "Current address cannot exceed 300 characters."
    );
  }

  const permanentAddress =
    normalizeString(
      data.permanentAddress
    );

  if (
    permanentAddress.length >
    300
  ) {
    throw new Error(
      "Permanent address cannot exceed 300 characters."
    );
  }

  return {
    name,
    headline,
    shortBio,
    email,
    phone,
    currentAddress,
    permanentAddress,
  };
};

/*
|--------------------------------------------------------------------------
| CLOUD FILE METADATA VALIDATION
|--------------------------------------------------------------------------
*/

const validateCloudFileMetadata = (
  fileData,
  type
) => {
  if (!isPlainObject(fileData)) {
    throw new Error(
      `${type} file data is required.`
    );
  }

  if (
    typeof fileData.url !== "string" ||
    !fileData.url.trim()
  ) {
    throw new Error(
      `${type} file URL is required.`
    );
  }

  if (
    typeof fileData.publicId !== "string" ||
    !fileData.publicId.trim()
  ) {
    throw new Error(
      `${type} cloud storage reference is required.`
    );
  }

  let fileUrl;

  try {
    fileUrl = new URL(fileData.url);
  } catch {
    throw new Error(
      `${type} file URL must be a valid Cloudinary URL.`
    );
  }

  if (
    fileUrl.protocol !== "https:" ||
    fileUrl.hostname !== "res.cloudinary.com" ||
    fileUrl.username ||
    fileUrl.password
  ) {
    throw new Error(
      `${type} file URL must point to secure Cloudinary storage.`
    );
  }

  const publicId =
    fileData.publicId.trim();

  if (
    publicId.length > 255 ||
    publicId.startsWith("/") ||
    publicId.includes("..") ||
    publicId.includes("\\") ||
    /[?#\s]/.test(publicId)
  ) {
    throw new Error(
      `${type} cloud storage reference is invalid.`
    );
  }

  const isResume =
    type.toLowerCase() === "resume";

  const expectedFolder =
    isResume
      ? "portfolio/resume/"
      : "portfolio/profile/";

  if (!publicId.startsWith(expectedFolder)) {
    throw new Error(
      `${type} cloud storage reference is outside the approved storage folder.`
    );
  }

  if (isResume) {
    if (
      !fileUrl.pathname.includes("/raw/authenticated/")
    ) {
      throw new Error(
        "Resume must use authenticated Cloudinary raw storage."
      );
    }

    if (
      fileData.resourceType !== "raw" ||
      fileData.deliveryType !== "authenticated"
    ) {
      throw new Error(
        "Resume storage metadata is invalid."
      );
    }

    if (
      fileData.mimeType !== ALLOWED_RESUME_MIME_TYPE
    ) {
      throw new Error(
        "Resume must be a PDF file."
      );
    }
  } else {
    if (
      !fileUrl.pathname.includes("/image/upload/")
    ) {
      throw new Error(
        "Profile photo must use public Cloudinary image storage."
      );
    }

    if (
      fileData.resourceType !== undefined &&
      fileData.resourceType !== "image"
    ) {
      throw new Error(
        "Profile photo storage type is invalid."
      );
    }

    if (
      fileData.deliveryType !== undefined &&
      fileData.deliveryType !== "upload"
    ) {
      throw new Error(
        "Profile photo delivery type is invalid."
      );
    }

    if (
      ![
        "image/jpeg",
        "image/png",
        "image/webp",
      ].includes(fileData.mimeType)
    ) {
      throw new Error(
        "Profile photo must be JPG, JPEG, PNG, or WEBP."
      );
    }
  }

  if (
    typeof fileData.originalName !== "string" ||
    !fileData.originalName.trim() ||
    fileData.originalName.length > 255
  ) {
    throw new Error(
      `${type} file name must contain 1 to 255 characters.`
    );
  }

  if (
    !Number.isSafeInteger(fileData.size) ||
    fileData.size <= 0
  ) {
    throw new Error(
      `${type} file size is invalid.`
    );
  }

  if (
    fileData.visible !== undefined &&
    typeof fileData.visible !== "boolean"
  ) {
    throw new Error(
      `${type} visibility must be true or false.`
    );
  }

  if (
    fileData.format !== undefined &&
    fileData.format !== null &&
    (
      typeof fileData.format !== "string" ||
      fileData.format.length > 20
    )
  ) {
    throw new Error(
      `${type} file format is invalid.`
    );
  }

  return fileData;
};

/*
|--------------------------------------------------------------------------
| GET ACTIVE PUBLIC PROFILE
|--------------------------------------------------------------------------
*/

const getProfile =
  async () => {
    const profile =
      await Profile.findOne({
        isActive: true,
      }).lean();

    return profile;
  };

/*
|--------------------------------------------------------------------------
| GET ADMIN PROFILE
|--------------------------------------------------------------------------
|
| Includes inactive profile because admin
| needs to manage it.
|
*/

const getAdminProfile =
  async () => {
    const profile =
      await Profile.findOne(
        {}
      ).lean();

    return profile;
  };

/*
|--------------------------------------------------------------------------
| CREATE INITIAL PROFILE
|--------------------------------------------------------------------------
*/

const createProfile =
  async (
    profileData = {}
  ) => {
    if (!isPlainObject(profileData)) {
      throw new Error(
        "Profile data must be provided as an object."
      );
    }

    const existingProfile =
      await Profile.findOne(
        {}
      );

    if (existingProfile) {
      const error =
        new Error(
          "A profile already exists. Please update the existing profile instead."
        );

      error.code =
        "PROFILE_ALREADY_EXISTS";

      throw error;
    }

    const validatedData =
      validateProfileData(
        profileData
      );

    const links =
      profileData.links === undefined
        ? []
        : normalizeLinks(
            profileData.links
          );

    const visibility =
      normalizeVisibility(
        profileData.visibility
      );

    if (profileData.profilePhoto) {
      validateCloudFileMetadata(
        profileData.profilePhoto,
        "Profile photo"
      );
    }

    if (profileData.resume) {
      validateCloudFileMetadata(
        profileData.resume,
        "Resume"
      );
    }

    const profile =
      await Profile.create({
        ...DEFAULT_PROFILE_DATA,

        ...validatedData,

        links,

        visibility,

        profilePhoto:
          profileData.profilePhoto ||
          null,

        resume:
          profileData.resume ||
          null,

        isActive:
          typeof profileData.isActive ===
          "boolean"
            ? profileData.isActive
            : true,
      });

    return profile;
  };

/*
|--------------------------------------------------------------------------
| UPDATE PROFILE
|--------------------------------------------------------------------------
*/

const updateProfile =
  async (
    profileData
  ) => {
    if (!isPlainObject(profileData)) {
      throw new Error(
        "Profile update data must be provided as an object."
      );
    }

    const profile =
      await Profile.findOne(
        {}
      );

    if (!profile) {
      const error =
        new Error(
          "Profile does not exist yet. Create the profile first."
        );

      error.code =
        "PROFILE_NOT_FOUND";

      throw error;
    }

    const dataToValidate = {
      name:
        profileData.name !==
        undefined
          ? profileData.name
          : profile.name,

      headline:
        profileData.headline !==
        undefined
          ? profileData.headline
          : profile.headline,

      shortBio:
        profileData.shortBio !==
        undefined
          ? profileData.shortBio
          : profile.shortBio,

      email:
        profileData.email !==
        undefined
          ? profileData.email
          : profile.email,

      phone:
        profileData.phone !==
        undefined
          ? profileData.phone
          : profile.phone,

      currentAddress:
        profileData.currentAddress !==
        undefined
          ? profileData.currentAddress
          : profile.currentAddress,

      permanentAddress:
        profileData.permanentAddress !==
        undefined
          ? profileData.permanentAddress
          : profile.permanentAddress,
    };

    const validatedData =
      validateProfileData(
        dataToValidate
      );

    profile.name =
      validatedData.name;

    profile.headline =
      validatedData.headline;

    profile.shortBio =
      validatedData.shortBio;

    profile.email =
      validatedData.email;

    profile.phone =
      validatedData.phone;

    profile.currentAddress =
      validatedData.currentAddress;

    profile.permanentAddress =
      validatedData.permanentAddress;

    /*
     * Optional links update.
     */

    if (
      profileData.links !==
      undefined
    ) {
      profile.links =
        normalizeLinks(
          profileData.links
        );
    }

    /*
     * Optional visibility update.
     */

    if (
      profileData.visibility !==
      undefined
    ) {
      profile.visibility =
        normalizeVisibility(
          profileData.visibility,
          {
            ...DEFAULT_PROFILE_DATA.visibility,
            ...(profile.visibility?.toObject
              ? profile.visibility.toObject()
              : profile.visibility || {}),
          }
        );
    }

    /*
     * Profile photo metadata.
     */

    if (
      profileData.profilePhoto !==
      undefined
    ) {
      if (
        profileData.profilePhoto !==
        null
      ) {
        validateCloudFileMetadata(
          profileData.profilePhoto,
          "Profile photo"
        );
      }

      profile.profilePhoto =
        profileData.profilePhoto;
    }

    /*
     * Resume metadata.
     */

    if (
      profileData.resume !==
      undefined
    ) {
      if (
        profileData.resume !==
        null
      ) {
        validateCloudFileMetadata(
          profileData.resume,
          "Resume"
        );

      }

      profile.resume =
        profileData.resume;
    }

    /*
     * Optional active status.
     */

    if (
      typeof profileData.isActive ===
      "boolean"
    ) {
      profile.isActive =
        profileData.isActive;
    }

    await profile.save();

    return profile;
  };

/*
|--------------------------------------------------------------------------
| UPDATE COMPLETE LINKS COLLECTION
|--------------------------------------------------------------------------
*/

const updateProfileLinks =
  async (
    links
  ) => {
    const normalizedLinks =
      normalizeLinks(
        links
      );

    const profile =
      await Profile.findOne(
        {}
      );

    if (!profile) {
      const error =
        new Error(
          "Profile does not exist."
        );

      error.code =
        "PROFILE_NOT_FOUND";

      throw error;
    }

    profile.links =
      normalizedLinks;

    await profile.save();

    return profile;
  };

/*
|--------------------------------------------------------------------------
| ADD PROFESSIONAL LINK
|--------------------------------------------------------------------------
*/

const addProfessionalLink =
  async (
    linkData
  ) => {
    const profile =
      await Profile.findOne(
        {}
      );

    if (!profile) {
      const error =
        new Error(
          "Profile does not exist."
        );

      error.code =
        "PROFILE_NOT_FOUND";

      throw error;
    }

    const newLink =
      normalizeLink(
        linkData,
        profile.links.length,
        false
      );

    profile.links.push(
      newLink
    );

    /*
     * Rebuild display order.
     */

    profile.links =
      profile.links.map(
        (
          link,
          index
        ) => {
          link.displayOrder =
            index;

          return link;
        }
      );

    await profile.save();

    return profile;
  };

/*
|--------------------------------------------------------------------------
| UPDATE PROFESSIONAL LINK
|--------------------------------------------------------------------------
*/

const updateProfessionalLink =
  async (
    linkId,
    linkData
  ) => {
    if (!mongoose.Types.ObjectId.isValid(linkId)) {
      throw new Error(
        "A valid professional link ID is required."
      );
    }

    if (!isPlainObject(linkData)) {
      throw new Error(
        "Professional link update data must be provided as an object."
      );
    }

    const profile =
      await Profile.findOne(
        {}
      );

    if (!profile) {
      const error =
        new Error(
          "Profile does not exist."
        );

      error.code =
        "PROFILE_NOT_FOUND";

      throw error;
    }

    const linkIndex =
      profile.links.findIndex(
        (
          link
        ) =>
          String(
            link._id
          ) ===
          String(linkId)
      );

    if (
      linkIndex ===
      -1
    ) {
      const error =
        new Error(
          "Professional link was not found."
        );

      error.code =
        "PROFILE_LINK_NOT_FOUND";

      throw error;
    }

    const existingLink =
      profile.links[
        linkIndex
      ];

    const mergedLink = {
      _id:
        existingLink._id,

      label:
        linkData.label !==
        undefined
          ? linkData.label
          : existingLink.label,

      url:
        linkData.url !==
        undefined
          ? linkData.url
          : existingLink.url,

      type:
        linkData.type !==
        undefined
          ? linkData.type
          : existingLink.type,

      visible:
        typeof linkData.visible ===
        "boolean"
          ? linkData.visible
          : existingLink.visible,

      displayOrder:
        linkData.displayOrder !==
        undefined
          ? linkData.displayOrder
          : existingLink.displayOrder,
    };

    const normalizedLink =
      normalizeLink(
        mergedLink,
        linkIndex
      );

    profile.links[
      linkIndex
    ] =
      normalizedLink;

    await profile.save();

    return profile;
  };

/*
|--------------------------------------------------------------------------
| DELETE PROFESSIONAL LINK
|--------------------------------------------------------------------------
*/

const deleteProfessionalLink =
  async (
    linkId
  ) => {
    if (!mongoose.Types.ObjectId.isValid(linkId)) {
      throw new Error(
        "A valid professional link ID is required."
      );
    }

    const profile =
      await Profile.findOne(
        {}
      );

    if (!profile) {
      const error =
        new Error(
          "Profile does not exist."
        );

      error.code =
        "PROFILE_NOT_FOUND";

      throw error;
    }

    const originalLength =
      profile.links.length;

    profile.links =
      profile.links.filter(
        (
          link
        ) =>
          String(
            link._id
          ) !==
          String(linkId)
      );

    if (
      profile.links.length ===
      originalLength
    ) {
      const error =
        new Error(
          "Professional link was not found."
        );

      error.code =
        "PROFILE_LINK_NOT_FOUND";

      throw error;
    }

    profile.links =
      profile.links.map(
        (
          link,
          index
        ) => {
          link.displayOrder =
            index;

          return link;
        }
      );

    await profile.save();

    return profile;
  };

/*
|--------------------------------------------------------------------------
| UPDATE PROFESSIONAL LINK VISIBILITY
|--------------------------------------------------------------------------
*/

const updateProfessionalLinkVisibility =
  async (
    linkId,
    visible
  ) => {
    if (!mongoose.Types.ObjectId.isValid(linkId)) {
      throw new Error(
        "A valid professional link ID is required."
      );
    }

    if (
      typeof visible !==
      "boolean"
    ) {
      throw new Error(
        "Link visibility must be true or false."
      );
    }

    const profile =
      await Profile.findOne(
        {}
      );

    if (!profile) {
      const error =
        new Error(
          "Profile does not exist."
        );

      error.code =
        "PROFILE_NOT_FOUND";

      throw error;
    }

    const link =
      profile.links.id(
        linkId
      );

    if (!link) {
      const error =
        new Error(
          "Professional link was not found."
        );

      error.code =
        "PROFILE_LINK_NOT_FOUND";

      throw error;
    }

    link.visible =
      visible;

    await profile.save();

    return profile;
  };

/*
|--------------------------------------------------------------------------
| UPDATE PROFILE VISIBILITY
|--------------------------------------------------------------------------
*/

const updateProfileVisibility =
  async (
    visibility
  ) => {
    if (!isPlainObject(visibility)) {
      throw new Error(
        "Visibility settings must be provided as an object."
      );
    }

    const allowedVisibilityFields =
      Object.keys(
        DEFAULT_PROFILE_DATA.visibility
      );

    const hasVisibilityUpdate =
      allowedVisibilityFields.some(
        (field) =>
          visibility[field] !== undefined
      );

    if (!hasVisibilityUpdate) {
      throw new Error(
        "At least one valid visibility setting is required."
      );
    }

    const profile =
      await Profile.findOne(
        {}
      );

    if (!profile) {
      const error =
        new Error(
          "Profile does not exist."
        );

      error.code =
        "PROFILE_NOT_FOUND";

      throw error;
    }

    profile.visibility =
      normalizeVisibility(
        visibility,
        {
          ...DEFAULT_PROFILE_DATA.visibility,
          ...(profile.visibility?.toObject
            ? profile.visibility.toObject()
            : profile.visibility || {}),
        }
      );

    await profile.save();

    return profile;
  };

/*
|--------------------------------------------------------------------------
| SET PROFILE PHOTO
|--------------------------------------------------------------------------
|
| Controller uploads the actual file to Cloudinary.
| This function stores the resulting metadata.
|
*/

const setProfilePhoto =
  async (
    photoData
  ) => {
    const profile =
      await Profile.findOne(
        {}
      );

    if (!profile) {
      const error =
        new Error(
          "Profile does not exist."
        );

      error.code =
        "PROFILE_NOT_FOUND";

      throw error;
    }

    validateCloudFileMetadata(
      photoData,
      "Profile photo"
    );

    profile.profilePhoto =
      photoData;

    await profile.save();

    return profile;
  };

/*
|--------------------------------------------------------------------------
| REMOVE PROFILE PHOTO
|--------------------------------------------------------------------------
*/

const removeProfilePhoto =
  async () => {
    const profile =
      await Profile.findOne(
        {}
      );

    if (!profile) {
      const error =
        new Error(
          "Profile does not exist."
        );

      error.code =
        "PROFILE_NOT_FOUND";

      throw error;
    }

    profile.profilePhoto =
      null;

    await profile.save();

    return profile;
  };

/*
|--------------------------------------------------------------------------
| SET RESUME
|--------------------------------------------------------------------------
|
| Controller/cloud storage layer provides metadata.
|
*/

const setResume =
  async (
    resumeData
  ) => {
    const profile =
      await Profile.findOne(
        {}
      );

    if (!profile) {
      const error =
        new Error(
          "Profile does not exist."
        );

      error.code =
        "PROFILE_NOT_FOUND";

      throw error;
    }

    validateCloudFileMetadata(
      resumeData,
      "Resume"
    );

    profile.resume =
      resumeData;

    await profile.save();

    return profile;
  };

/*
|--------------------------------------------------------------------------
| REMOVE RESUME
|--------------------------------------------------------------------------
*/

const removeResume =
  async () => {
    const profile =
      await Profile.findOne(
        {}
      );

    if (!profile) {
      const error =
        new Error(
          "Profile does not exist."
        );

      error.code =
        "PROFILE_NOT_FOUND";

      throw error;
    }

    profile.resume =
      null;

    await profile.save();

    return profile;
  };

/*
|--------------------------------------------------------------------------
| SET PROFILE ACTIVE STATUS
|--------------------------------------------------------------------------
*/

const setProfileActiveStatus =
  async (
    isActive
  ) => {
    if (
      typeof isActive !==
      "boolean"
    ) {
      throw new Error(
        "Profile active status must be true or false."
      );
    }

    const profile =
      await Profile.findOne(
        {}
      );

    if (!profile) {
      const error =
        new Error(
          "Profile does not exist."
        );

      error.code =
        "PROFILE_NOT_FOUND";

      throw error;
    }

    profile.isActive =
      isActive;

    await profile.save();

    return profile;
  };

/*
|--------------------------------------------------------------------------
| DELETE PROFILE
|--------------------------------------------------------------------------
|
| MongoDB document deletion only.
|
| Cloudinary assets must be cleaned by the
| controller/cloudinary service before/around
| this operation.
|
*/

const deleteProfile =
  async () => {
    const profile =
      await Profile.findOne(
        {}
      );

    if (!profile) {
      const error =
        new Error(
          "Profile does not exist."
        );

      error.code =
        "PROFILE_NOT_FOUND";

      throw error;
    }

    await Profile.deleteOne({
      _id: profile._id,
    });

    return {
      deleted: true,

      profileId:
        String(
          profile._id
        ),
    };
  };

/*
|--------------------------------------------------------------------------
| PUBLIC PROFILE SANITIZER
|--------------------------------------------------------------------------
|
| This is the final backend safety layer before
| profile data reaches the public frontend.
|
*/

const sanitizeProfileForPublic =
  (profile) => {
    if (!profile) {
      return null;
    }

    const profileObject =
      typeof profile.toObject ===
      "function"
        ? profile.toObject()
        : {
            ...profile,
          };

    /*
     * Inactive profile must never be public.
     */

    if (
      profileObject.isActive ===
      false
    ) {
      return null;
    }

    const visibility =
      normalizeVisibility(
        profileObject.visibility
      );

    const publicProfile = {
      _id: profileObject._id,
      name: profileObject.name,
      headline: profileObject.headline,
      shortBio: profileObject.shortBio,

      profilePhoto:
        profileObject.profilePhoto &&
        profileObject.profilePhoto.visible !== false &&
        typeof profileObject.profilePhoto.url === "string"
          ? {
              url: profileObject.profilePhoto.url,
            }
          : null,

      links:
        Array.isArray(profileObject.links)
          ? profileObject.links
              .filter(
                (link) =>
                  link &&
                  link.visible !== false
              )
              .sort(
                (first, second) =>
                  (
                    Number.isInteger(first.displayOrder)
                      ? first.displayOrder
                      : 0
                  ) -
                  (
                    Number.isInteger(second.displayOrder)
                      ? second.displayOrder
                      : 0
                  )
              )
              .map(
                (link) => ({
                  _id: link._id,
                  label: link.label,
                  url: link.url,
                  type: link.type,
                  displayOrder: link.displayOrder,
                })
              )
          : [],
    };

    /*
     * Contact fields are included only when
     * their corresponding visibility setting is enabled.
     */

    if (visibility.email) {
      publicProfile.email =
        profileObject.email;
    }

    if (visibility.phone) {
      publicProfile.phone =
        profileObject.phone;
    }

    if (visibility.currentAddress) {
      publicProfile.currentAddress =
        profileObject.currentAddress;
    }

    if (visibility.permanentAddress) {
      publicProfile.permanentAddress =
        profileObject.permanentAddress;
    }

    return publicProfile;
  };

/*
|--------------------------------------------------------------------------
| EXPORTS
|--------------------------------------------------------------------------
*/

module.exports = {
  DEFAULT_PROFILE_DATA,

  getProfile,
  getAdminProfile,

  createProfile,
  updateProfile,

  updateProfileLinks,

  addProfessionalLink,
  updateProfessionalLink,
  deleteProfessionalLink,
  updateProfessionalLinkVisibility,

  updateProfileVisibility,

  setProfilePhoto,
  removeProfilePhoto,

  setResume,
  removeResume,

  setProfileActiveStatus,

  deleteProfile,

  sanitizeProfileForPublic,
};