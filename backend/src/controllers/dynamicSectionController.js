const {
  getAdminSections,
  getAdminSectionById,
  createSection,
  updateSection,
  updateSectionStatus,
  reorderSections,
  deleteSection,

  getAdminItems,
  getAdminItemById,
  createItem,
  updateItem,
  updateItemStatus,
  reorderItems,
  deleteItem,

  getPublicSections,
  getPublicSectionBySlug,
  getPublicItemById,
} = require("../services/dynamicSectionService");

const {
  uploadDynamicSectionImage,
  deleteDynamicSectionImage,
} = require("../services/cloudinaryService");


/*
|--------------------------------------------------------------------------
| DYNAMIC SECTION CONTROLLER
|--------------------------------------------------------------------------
|
| This controller is intentionally limited to HTTP concerns:
| - Read route parameters and request payloads.
| - Call the Dynamic Section service.
| - Return consistent JSON responses and HTTP status codes.
| - Return safe, consistent errors without exposing internal details.
|
| Authentication/authorization is not performed here. The admin router must
| apply protectAdmin to every admin route, including image operations.
|
| Image uploads use the dedicated Dynamic Section upload middleware and
| Cloudinary folder. Every upload route must be protected by protectAdmin.
| Never accept arbitrary Cloudinary public IDs for deletion: the image must
| already belong to the requested Dynamic Section item.
|--------------------------------------------------------------------------
*/

/*
|--------------------------------------------------------------------------
| COMMON RESPONSE HELPERS
|--------------------------------------------------------------------------
*/

const sendSuccess = (
  res,
  statusCode,
  message,
  data = {}
) => {
  return res.status(statusCode).json({
    success: true,
    message,
    ...data,
  });
};

const handleControllerError = (
  res,
  error,
  fallbackMessage
) => {
  console.error(
    `[DynamicSectionController] ${fallbackMessage}`,
    error
  );

  // Service errors carry statusCode. Map common Mongoose errors as client
  // errors too, so malformed IDs and invalid documents do not become 500s.
  let statusCode =
    Number.isInteger(error?.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
      ? error.statusCode
      : 500;

  if (statusCode === 500 && error?.name === "CastError") {
    statusCode = 400;
  } else if (statusCode === 500 && error?.name === "ValidationError") {
    statusCode = 400;
  } else if (statusCode === 500 && error?.code === 11000) {
    statusCode = 409;
  }

  return res.status(statusCode).json({
    success: false,
    message:
      statusCode === 500
        ? fallbackMessage
        : error?.message || fallbackMessage,
  });
};

const getRequestBody = (req) => {
  if (
    !req.body ||
    typeof req.body !== "object" ||
    Array.isArray(req.body)
  ) {
    const error = new Error("Request body must be a valid object.");
    error.statusCode = 400;
    throw error;
  }

  return req.body;
};

/*
|--------------------------------------------------------------------------
| ADMIN: GET ALL SECTIONS
|--------------------------------------------------------------------------
|
| GET /api/admin/dynamic-sections
|--------------------------------------------------------------------------
*/

const getAdminSectionsController = async (req, res) => {
  try {
    const sections = await getAdminSections();

    return sendSuccess(
      res,
      200,
      "Dynamic sections fetched successfully.",
      { sections }
    );
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "Unable to fetch dynamic sections."
    );
  }
};

/*
|--------------------------------------------------------------------------
| ADMIN: GET ONE SECTION
|--------------------------------------------------------------------------
|
| GET /api/admin/dynamic-sections/:sectionId
|--------------------------------------------------------------------------
*/

const getAdminSectionByIdController = async (req, res) => {
  try {
    const section = await getAdminSectionById(
      req.params.sectionId
    );

    return sendSuccess(
      res,
      200,
      "Dynamic section fetched successfully.",
      { section }
    );
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "Unable to fetch dynamic section."
    );
  }
};

/*
|--------------------------------------------------------------------------
| ADMIN: CREATE SECTION
|--------------------------------------------------------------------------
|
| POST /api/admin/dynamic-sections
|--------------------------------------------------------------------------
*/

const createSectionController = async (req, res) => {
  try {
    const section = await createSection(
      getRequestBody(req)
    );

    return sendSuccess(
      res,
      201,
      "Dynamic section created successfully.",
      { section }
    );
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "Unable to create dynamic section."
    );
  }
};

/*
|--------------------------------------------------------------------------
| ADMIN: UPDATE SECTION
|--------------------------------------------------------------------------
|
| PATCH /api/admin/dynamic-sections/:sectionId
|--------------------------------------------------------------------------
*/

const updateSectionController = async (req, res) => {
  try {
    const section = await updateSection(
      req.params.sectionId,
      getRequestBody(req)
    );

    return sendSuccess(
      res,
      200,
      "Dynamic section updated successfully.",
      { section }
    );
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "Unable to update dynamic section."
    );
  }
};

/*
|--------------------------------------------------------------------------
| ADMIN: UPDATE SECTION STATUS / VISIBILITY
|--------------------------------------------------------------------------
|
| PATCH /api/admin/dynamic-sections/:sectionId/status
|
| Body:
| {
|   "isActive": true,
|   "isVisible": true
| }
|--------------------------------------------------------------------------
*/

const updateSectionStatusController = async (req, res) => {
  try {
    const section = await updateSectionStatus(
      req.params.sectionId,
      getRequestBody(req)
    );

    return sendSuccess(
      res,
      200,
      "Dynamic section status updated successfully.",
      { section }
    );
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "Unable to update dynamic section status."
    );
  }
};

/*
|--------------------------------------------------------------------------
| ADMIN: REORDER SECTIONS
|--------------------------------------------------------------------------
|
| PATCH /api/admin/dynamic-sections/reorder
|
| Body:
| {
|   "orderedIds": ["sectionId1", "sectionId2"]
| }
|--------------------------------------------------------------------------
*/

const reorderSectionsController = async (req, res) => {
  try {
    const body = getRequestBody(req);
    const sections = await reorderSections(body.orderedIds);

    return sendSuccess(
      res,
      200,
      "Dynamic sections reordered successfully.",
      { sections }
    );
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "Unable to reorder dynamic sections."
    );
  }
};

/*
|--------------------------------------------------------------------------
| ADMIN: DELETE SECTION
|--------------------------------------------------------------------------
|
| DELETE /api/admin/dynamic-sections/:sectionId
|
| The service deletes the section and its child items, then attempts
| Cloudinary cleanup for all images associated with those items.
|--------------------------------------------------------------------------
*/

const deleteSectionController = async (req, res) => {
  try {
    const result = await deleteSection(
      req.params.sectionId
    );

    return sendSuccess(
      res,
      200,
      "Dynamic section and its items deleted successfully.",
      result
    );
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "Unable to delete dynamic section."
    );
  }
};

/*
|--------------------------------------------------------------------------
| ADMIN: GET ALL ITEMS IN A SECTION
|--------------------------------------------------------------------------
|
| GET /api/admin/dynamic-sections/:sectionId/items
|--------------------------------------------------------------------------
*/

const getAdminItemsController = async (req, res) => {
  try {
    const items = await getAdminItems(
      req.params.sectionId
    );

    return sendSuccess(
      res,
      200,
      "Dynamic section items fetched successfully.",
      { items }
    );
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "Unable to fetch dynamic section items."
    );
  }
};

/*
|--------------------------------------------------------------------------
| ADMIN: GET ONE ITEM
|--------------------------------------------------------------------------
|
| GET /api/admin/dynamic-sections/items/:itemId
|--------------------------------------------------------------------------
*/

const getAdminItemByIdController = async (req, res) => {
  try {
    const item = await getAdminItemById(
      req.params.itemId
    );

    return sendSuccess(
      res,
      200,
      "Dynamic section item fetched successfully.",
      { item }
    );
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "Unable to fetch dynamic section item."
    );
  }
};

/*
|--------------------------------------------------------------------------
| ADMIN: CREATE ITEM
|--------------------------------------------------------------------------
|
| POST /api/admin/dynamic-sections/:sectionId/items
|
| `values`, `links`, `media` metadata and optional `timeline` are validated
| by dynamicSectionService against the parent section's field definitions.
|--------------------------------------------------------------------------
*/

const createItemController = async (req, res) => {
  try {
    const item = await createItem(
      req.params.sectionId,
      getRequestBody(req)
    );

    return sendSuccess(
      res,
      201,
      "Dynamic section item created successfully.",
      { item }
    );
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "Unable to create dynamic section item."
    );
  }
};

/*
|--------------------------------------------------------------------------
| ADMIN: UPDATE ITEM
|--------------------------------------------------------------------------
|
| PATCH /api/admin/dynamic-sections/items/:itemId
|--------------------------------------------------------------------------
*/

const updateItemController = async (req, res) => {
  try {
    const item = await updateItem(
      req.params.itemId,
      getRequestBody(req)
    );

    return sendSuccess(
      res,
      200,
      "Dynamic section item updated successfully.",
      { item }
    );
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "Unable to update dynamic section item."
    );
  }
};

/*
|--------------------------------------------------------------------------
| ADMIN: UPDATE ITEM STATUS
|--------------------------------------------------------------------------
|
| PATCH /api/admin/dynamic-sections/items/:itemId/status
|
| Body may contain:
| {
|   "isActive": true,
|   "isVisible": true,
|   "isFeatured": false
| }
|--------------------------------------------------------------------------
*/

const updateItemStatusController = async (req, res) => {
  try {
    const item = await updateItemStatus(
      req.params.itemId,
      getRequestBody(req)
    );

    return sendSuccess(
      res,
      200,
      "Dynamic section item status updated successfully.",
      { item }
    );
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "Unable to update dynamic section item status."
    );
  }
};

/*
|--------------------------------------------------------------------------
| ADMIN: REORDER ITEMS
|--------------------------------------------------------------------------
|
| PATCH /api/admin/dynamic-sections/:sectionId/items/reorder
|
| Body:
| {
|   "orderedIds": ["itemId1", "itemId2"]
| }
|--------------------------------------------------------------------------
*/

const reorderItemsController = async (req, res) => {
  try {
    const body = getRequestBody(req);

    const items = await reorderItems(
      req.params.sectionId,
      body.orderedIds
    );

    return sendSuccess(
      res,
      200,
      "Dynamic section items reordered successfully.",
      { items }
    );
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "Unable to reorder dynamic section items."
    );
  }
};

/*
|--------------------------------------------------------------------------
| ADMIN: DELETE ITEM
|--------------------------------------------------------------------------
|
| DELETE /api/admin/dynamic-sections/items/:itemId
|
| The service removes the MongoDB item and attempts to delete its
| associated Cloudinary images.
|--------------------------------------------------------------------------
*/

const deleteItemController = async (req, res) => {
  try {
    const result = await deleteItem(
      req.params.itemId
    );

    return sendSuccess(
      res,
      200,
      "Dynamic section item deleted successfully.",
      result
    );
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "Unable to delete dynamic section item."
    );
  }
};


/*
|--------------------------------------------------------------------------
| DYNAMIC SECTION IMAGE HELPERS
|--------------------------------------------------------------------------
*/

const createUploadError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const getUploadedFiles = (req) => {
  if (req.file) return [req.file];

  if (Array.isArray(req.files)) {
    return req.files.filter(Boolean);
  }

  // Support multer.fields() as well as multer.array()/any().
  if (req.files && typeof req.files === "object") {
    return Object.values(req.files)
      .flatMap((files) => (Array.isArray(files) ? files : []))
      .filter(Boolean);
  }

  return [];
};

const getImageFieldForItem = async (itemId, fieldKey) => {
  const item = await getAdminItemById(itemId);

  if (!item) {
    throw createUploadError("Dynamic section item was not found.", 404);
  }

  const normalizedFieldKey =
    typeof fieldKey === "string"
      ? fieldKey.trim().toLowerCase()
      : "";

  if (!normalizedFieldKey) {
    throw createUploadError("Image field key is required.");
  }

  const sectionId = item.section?._id || item.section;
  const section = sectionId
    ? await getAdminSectionById(String(sectionId))
    : null;

  if (!section) {
    throw createUploadError("The parent Dynamic Section was not found.", 404);
  }

  const field = (section.fields || []).find(
    (entry) =>
      entry.key === normalizedFieldKey &&
      entry.isActive !== false &&
      ["single-image", "multiple-images"].includes(entry.type)
  );

  if (!field) {
    throw createUploadError(
      "The requested field is not an active image field in this section.",
      400
    );
  }

  return {
    item,
    section,
    field,
  };
};

const toDynamicImageMetadata = (
  uploadedImage,
  fieldKey,
  displayOrder,
  isPrimary = false
) => ({
  fieldKey,
  publicId: uploadedImage.publicId,
  secureUrl: uploadedImage.url,
  resourceType: "image",
  format: uploadedImage.format || "",
  originalName: uploadedImage.originalName || "",
  mimeType: uploadedImage.mimeType || "",
  size: uploadedImage.size || 0,
  width: uploadedImage.width || null,
  height: uploadedImage.height || null,
  altText: "",
  caption: "",
  displayOrder,
  isPrimary,
  isVisible: true,
  isActive: true,
});

const cleanupNewCloudinaryImages = async (images = []) => {
  for (const image of images) {
    if (
      !image?.publicId ||
      typeof image.publicId !== "string" ||
      !image.publicId.startsWith("portfolio/dynamic-sections/")
    ) continue;

    try {
      await deleteDynamicSectionImage(image.publicId);
    } catch (cleanupError) {
      console.error(
        `[DynamicSectionController] Unable to clean up newly uploaded image ${image.publicId}.`,
        cleanupError
      );
    }
  }
};

/*
|--------------------------------------------------------------------------
| ADMIN: UPLOAD / REPLACE ITEM IMAGES
|--------------------------------------------------------------------------
|
| POST /api/admin/dynamic-sections/items/:itemId/images
|
| Multipart fields:
| - image: one image
| - images: multiple images (up to 10)
| - fieldKey: configured single-image / multiple-images field key
| - replacePublicId: optional existing image public ID to replace
|
| Single-image fields automatically replace their current image.
| Multiple-image fields append images unless replacePublicId is supplied.
|--------------------------------------------------------------------------
*/

const uploadItemImagesController = async (req, res) => {
  const uploadedImages = [];

  try {
    const files = getUploadedFiles(req);

    if (files.length === 0) {
      throw createUploadError("Please select at least one image.");
    }

    if (files.length > 10) {
      throw createUploadError(
        "A maximum of 10 images can be uploaded in one request."
      );
    }

    const fieldKey =
      typeof req.body?.fieldKey === "string"
        ? req.body.fieldKey.trim().toLowerCase()
        : "";

    const { item, field } = await getImageFieldForItem(
      req.params.itemId,
      fieldKey
    );

    if (field.type === "single-image" && files.length !== 1) {
      throw createUploadError(
        `The "${field.label}" field accepts only one image per upload.`
      );
    }

    const currentMedia = (item.media || []).map((image) =>
      typeof image.toObject === "function"
        ? image.toObject()
        : { ...image }
    );

    const replacePublicId =
      typeof req.body?.replacePublicId === "string"
        ? req.body.replacePublicId.trim()
        : "";

    let retainedMedia = currentMedia;

    if (replacePublicId) {
      const replacementTarget = currentMedia.find(
        (image) =>
          image.publicId === replacePublicId &&
          image.fieldKey === field.key
      );

      if (!replacementTarget) {
        throw createUploadError(
          "The image selected for replacement does not belong to this item and field.",
          404
        );
      }

      if (files.length !== 1) {
        throw createUploadError(
          "Replace operation accepts exactly one image."
        );
      }

      retainedMedia = currentMedia.filter(
        (image) => image.publicId !== replacePublicId
      );
    } else if (field.type === "single-image") {
      // A single-image field has one canonical image. Uploading a new image
      // replaces the old one, while the service performs post-save cleanup.
      retainedMedia = currentMedia.filter(
        (image) => image.fieldKey !== field.key
      );
    }

    if (retainedMedia.length + files.length > 30) {
      throw createUploadError(
        "This item cannot contain more than 30 images."
      );
    }

    for (const file of files) {
      const cloudinaryImage =
        await uploadDynamicSectionImage(file);

      if (
        !cloudinaryImage?.publicId ||
        !cloudinaryImage?.url
      ) {
        throw createUploadError(
          "Cloudinary did not return valid image metadata.",
          502
        );
      }

      uploadedImages.push(cloudinaryImage);
    }

    const nextDisplayOrder = retainedMedia.reduce(
      (highest, image) =>
        image.fieldKey === field.key
          ? Math.max(highest, Number(image.displayOrder) || 0)
          : highest,
      -1
    ) + 1;

    const newMedia = uploadedImages.map(
      (image, index) =>
        toDynamicImageMetadata(
          image,
          field.key,
          nextDisplayOrder + index,
          retainedMedia
            .filter((entry) => entry.fieldKey === field.key)
            .every((entry) => entry.isPrimary !== true) &&
            index === 0
        )
    );

    const updatedItem = await updateItem(
      req.params.itemId,
      {
        values: item.values || [],
        links: item.links || [],
        media: [...retainedMedia, ...newMedia],
        timeline: item.timeline || {},
        isVisible: item.isVisible,
        isFeatured: item.isFeatured,
        isActive: item.isActive,
        displayOrder: item.displayOrder,
      }
    );

    if (Array.isArray(updatedItem._cloudinaryCleanupFailures) &&
        updatedItem._cloudinaryCleanupFailures.length > 0) {
      console.error(
        "[DynamicSectionController] Some replaced images could not be removed from Cloudinary.",
        updatedItem._cloudinaryCleanupFailures
      );
    }

    const cleanupFailures =
      updatedItem._cloudinaryCleanupFailures || [];

    return sendSuccess(
      res,
      replacePublicId || field.type === "single-image" ? 200 : 201,
      replacePublicId || field.type === "single-image"
        ? cleanupFailures.length > 0
          ? "Image replaced in MongoDB. The previous Cloudinary image needs cleanup retry."
          : "Dynamic section image replaced successfully."
        : "Dynamic section images uploaded successfully.",
      {
        item: updatedItem,
        cleanupFailures,
      }
    );
  } catch (error) {
    await cleanupNewCloudinaryImages(uploadedImages);

    return handleControllerError(
      res,
      error,
      "Unable to upload dynamic section images."
    );
  }
};

/*
|--------------------------------------------------------------------------
| ADMIN: DELETE ITEM IMAGE
|--------------------------------------------------------------------------
|
| DELETE /api/admin/dynamic-sections/items/:itemId/images
|
| JSON body:
| {
|   "publicId": "portfolio/dynamic-sections/..."
| }
|
| The public ID is accepted only when the image is already attached to this
| exact item. The service saves the metadata change first, then cleans up
| the removed Cloudinary asset.
|--------------------------------------------------------------------------
*/

const deleteItemImageController = async (req, res) => {
  try {
    const publicId =
      typeof req.body?.publicId === "string"
        ? req.body.publicId.trim()
        : "";

    if (!publicId) {
      throw createUploadError("Image public ID is required.");
    }

    const item = await getAdminItemById(req.params.itemId);

    if (!item) {
      throw createUploadError("Dynamic section item was not found.", 404);
    }

    const currentMedia = (item.media || []).map((image) =>
      typeof image.toObject === "function"
        ? image.toObject()
        : { ...image }
    );

    const imageToDelete = currentMedia.find(
      (image) => image.publicId === publicId
    );

    if (!imageToDelete) {
      throw createUploadError(
        "The requested image does not belong to this item.",
        404
      );
    }

    let remainingMedia = currentMedia.filter(
      (image) => image.publicId !== publicId
    );

    // Preserve one primary image per image field. If the primary image is
    // deleted, promote the earliest remaining image in that same field.
    if (imageToDelete.isPrimary === true) {
      const sameFieldImages = remainingMedia
        .filter((image) => image.fieldKey === imageToDelete.fieldKey)
        .sort(
          (a, b) =>
            (Number(a.displayOrder) || 0) -
            (Number(b.displayOrder) || 0)
        );

      if (sameFieldImages.length > 0) {
        const promotedPublicId = sameFieldImages[0].publicId;

        remainingMedia = remainingMedia.map((image) => ({
          ...image,
          isPrimary: image.publicId === promotedPublicId
            ? true
            : image.fieldKey === imageToDelete.fieldKey
              ? false
              : image.isPrimary === true,
        }));
      }
    }

    const sectionId = item.section?._id || item.section;
    const section = await getAdminSectionById(String(sectionId));

    if (!section) {
      throw createUploadError("The parent Dynamic Section was not found.", 404);
    }

    // A published item must not remain public after its last required image
    // is removed. Hide it first (while the current required asset still
    // exists), then persist the media deletion as a valid hidden draft.
    const missingRequiredImage = (section.fields || []).some((field) =>
      field.isActive !== false &&
      field.isRequired === true &&
      ["single-image", "multiple-images"].includes(field.type) &&
      !remainingMedia.some((image) => image.fieldKey === field.key)
    );

    let itemForUpdate = item;

    if (missingRequiredImage && item.isVisible !== false) {
      itemForUpdate = await updateItem(
        req.params.itemId,
        {
          values: item.values || [],
          links: item.links || [],
          media: currentMedia,
          timeline: item.timeline || {},
          isVisible: false,
          isFeatured: item.isFeatured,
          isActive: item.isActive,
          displayOrder: item.displayOrder,
        }
      );
    }

    const updatedItem = await updateItem(
      req.params.itemId,
      {
        values: itemForUpdate.values || [],
        links: itemForUpdate.links || [],
        media: remainingMedia,
        timeline: itemForUpdate.timeline || {},
        isVisible: itemForUpdate.isVisible,
        isFeatured: itemForUpdate.isFeatured,
        isActive: itemForUpdate.isActive,
        displayOrder: itemForUpdate.displayOrder,
      }
    );

    const cleanupFailures =
      updatedItem._cloudinaryCleanupFailures || [];

    if (cleanupFailures.length > 0) {
      console.error(
        "[DynamicSectionController] Image metadata was removed, but Cloudinary cleanup needs retry.",
        cleanupFailures
      );
    }

    return sendSuccess(
      res,
      200,
      cleanupFailures.length > 0
        ? "Image removed from the item. Cloudinary cleanup requires retry."
        : missingRequiredImage
          ? "Required image deleted. The item was automatically hidden until a replacement is uploaded."
          : "Dynamic section image deleted successfully.",
      {
        item: updatedItem,
        cleanupFailures,
      }
    );
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "Unable to delete dynamic section image."
    );
  }
};

/*
|--------------------------------------------------------------------------
| PUBLIC: GET ALL PUBLIC SECTIONS
|--------------------------------------------------------------------------
|
| GET /api/dynamic-sections
|
| The service returns only active + visible sections and items.
|--------------------------------------------------------------------------
*/

const getPublicSectionsController = async (req, res) => {
  try {
    const sections = await getPublicSections();

    return sendSuccess(
      res,
      200,
      "Public dynamic sections fetched successfully.",
      { sections }
    );
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "Unable to fetch public dynamic sections."
    );
  }
};

/*
|--------------------------------------------------------------------------
| PUBLIC: GET ONE SECTION BY SLUG
|--------------------------------------------------------------------------
|
| GET /api/dynamic-sections/:slug
|--------------------------------------------------------------------------
*/

const getPublicSectionBySlugController = async (req, res) => {
  try {
    const section = await getPublicSectionBySlug(
      req.params.slug
    );

    return sendSuccess(
      res,
      200,
      "Public dynamic section fetched successfully.",
      { section }
    );
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "Unable to fetch public dynamic section."
    );
  }
};

/*
|--------------------------------------------------------------------------
| PUBLIC: GET ONE ITEM
|--------------------------------------------------------------------------
|
| GET /api/dynamic-sections/items/:itemId
|--------------------------------------------------------------------------
*/

const getPublicItemByIdController = async (req, res) => {
  try {
    const item = await getPublicItemById(
      req.params.itemId
    );

    return sendSuccess(
      res,
      200,
      "Public dynamic section item fetched successfully.",
      { item }
    );
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "Unable to fetch public dynamic section item."
    );
  }
};

/*
|--------------------------------------------------------------------------
| EXPORTS
|--------------------------------------------------------------------------
*/

module.exports = {
  // Admin: sections
  getAdminSectionsController,
  getAdminSectionByIdController,
  createSectionController,
  updateSectionController,
  updateSectionStatusController,
  reorderSectionsController,
  deleteSectionController,

  // Admin: items
  getAdminItemsController,
  getAdminItemByIdController,
  createItemController,
  updateItemController,
  updateItemStatusController,
  reorderItemsController,
  deleteItemController,
  uploadItemImagesController,
  deleteItemImageController,

  // Public
  getPublicSectionsController,
  getPublicSectionBySlugController,
  getPublicItemByIdController,
};