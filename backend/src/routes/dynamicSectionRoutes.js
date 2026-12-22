const express = require("express");

/*
|--------------------------------------------------------------------------
| DYNAMIC SECTION CONTROLLERS
|--------------------------------------------------------------------------
*/

const {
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
} = require("../controllers/dynamicSectionController");

/*
|--------------------------------------------------------------------------
| ADMIN AUTHENTICATION
|--------------------------------------------------------------------------
*/

const {
  protectAdmin,
} = require("../middleware/authMiddleware");

/*
|--------------------------------------------------------------------------
| DYNAMIC SECTION IMAGE UPLOAD MIDDLEWARE
|--------------------------------------------------------------------------
*/

const {
  uploadDynamicSectionImage,
  uploadDynamicSectionImages,
} = require("../middleware/dynamicSectionUploadMiddleware");

/*
|--------------------------------------------------------------------------
| PUBLIC DYNAMIC SECTION ROUTES
|--------------------------------------------------------------------------
|
| Base:
| /api/dynamic-sections
|
| These endpoints expose only public-safe data returned by the service.
| No admin credentials are required for public read operations.
|
*/

const publicDynamicSectionRouter = express.Router();

/*
|--------------------------------------------------------------------------
| GET ALL PUBLIC DYNAMIC SECTIONS
|--------------------------------------------------------------------------
|
| GET /api/dynamic-sections
|
*/

publicDynamicSectionRouter.get(
  "/",
  getPublicSectionsController
);

/*
|--------------------------------------------------------------------------
| GET PUBLIC ITEM BY ID
|--------------------------------------------------------------------------
|
| GET /api/dynamic-sections/items/:itemId
|
| Keep this explicit route before the generic slug route.
|
*/

publicDynamicSectionRouter.get(
  "/items/:itemId",
  getPublicItemByIdController
);

/*
|--------------------------------------------------------------------------
| GET ONE PUBLIC SECTION BY SLUG
|--------------------------------------------------------------------------
|
| GET /api/dynamic-sections/:slug
|
*/

publicDynamicSectionRouter.get(
  "/:slug",
  getPublicSectionBySlugController
);

/*
|--------------------------------------------------------------------------
| ADMIN DYNAMIC SECTION ROUTES
|--------------------------------------------------------------------------
|
| Base:
| /api/admin/dynamic-sections
|
| Every route in this router is protected by protectAdmin.
| Router-level protection ensures newly added admin endpoints are
| protected automatically.
|
*/

const adminDynamicSectionRouter = express.Router();

/*
|--------------------------------------------------------------------------
| ADMIN AUTHENTICATION / AUTHORIZATION
|--------------------------------------------------------------------------
*/

adminDynamicSectionRouter.use(
  protectAdmin
);

/*
|--------------------------------------------------------------------------
| SECTION MANAGEMENT
|--------------------------------------------------------------------------
*/

/*
| GET /api/admin/dynamic-sections
|
| Fetch all sections, including hidden and inactive sections.
|
*/

adminDynamicSectionRouter.get(
  "/",
  getAdminSectionsController
);

/*
| POST /api/admin/dynamic-sections
|
| Create a section and its custom field definitions.
|
*/

adminDynamicSectionRouter.post(
  "/",
  createSectionController
);

/*
| PATCH /api/admin/dynamic-sections/reorder
|
| Expected JSON:
| {
|   "orderedIds": ["sectionId1", "sectionId2"]
| }
|
| Declare before /:sectionId to avoid route ambiguity.
|
*/

adminDynamicSectionRouter.patch(
  "/reorder",
  reorderSectionsController
);

/*
| GET /api/admin/dynamic-sections/:sectionId
|
| Fetch one section for the Admin editor.
|
*/

adminDynamicSectionRouter.get(
  "/:sectionId",
  getAdminSectionByIdController
);

/*
| PATCH /api/admin/dynamic-sections/:sectionId
|
| Update section details and custom field definitions.
|
*/

adminDynamicSectionRouter.patch(
  "/:sectionId",
  updateSectionController
);

/*
| PATCH /api/admin/dynamic-sections/:sectionId/status
|
| Update section active / public visibility status.
|
*/

adminDynamicSectionRouter.patch(
  "/:sectionId/status",
  updateSectionStatusController
);

/*
| DELETE /api/admin/dynamic-sections/:sectionId
|
| Delete the section and its child items through the service.
|
*/

adminDynamicSectionRouter.delete(
  "/:sectionId",
  deleteSectionController
);

/*
|--------------------------------------------------------------------------
| ITEM MANAGEMENT
|--------------------------------------------------------------------------
*/

/*
| GET /api/admin/dynamic-sections/:sectionId/items
|
| Fetch all items belonging to one section.
|
*/

adminDynamicSectionRouter.get(
  "/:sectionId/items",
  getAdminItemsController
);

/*
| POST /api/admin/dynamic-sections/:sectionId/items
|
| Create an item using the parent section's configured fields.
|
*/

adminDynamicSectionRouter.post(
  "/:sectionId/items",
  createItemController
);

/*
| PATCH /api/admin/dynamic-sections/:sectionId/items/reorder
|
| Expected JSON:
| {
|   "orderedIds": ["itemId1", "itemId2"]
| }
|
*/

adminDynamicSectionRouter.patch(
  "/:sectionId/items/reorder",
  reorderItemsController
);

/*
|--------------------------------------------------------------------------
| ITEM IMAGE MANAGEMENT
|--------------------------------------------------------------------------
|
| All image routes inherit protectAdmin from the router above.
|
| IMPORTANT:
| - Single upload uses multipart field name: image
| - Multiple upload uses multipart field name: images
| - Both require multipart text field: fieldKey
| - Replacement may additionally send: replacePublicId
|
*/

/*
| POST /api/admin/dynamic-sections/items/:itemId/images
|
| Upload one image.
| The controller verifies that fieldKey belongs to an active image field.
|
*/

adminDynamicSectionRouter.post(
  "/items/:itemId/images",
  uploadDynamicSectionImage,
  uploadItemImagesController
);

/*
| POST /api/admin/dynamic-sections/items/:itemId/images/bulk
|
| Upload multiple images (maximum 10 per request).
| The controller verifies that fieldKey is configured as multiple-images.
|
*/

adminDynamicSectionRouter.post(
  "/items/:itemId/images/bulk",
  uploadDynamicSectionImages,
  uploadItemImagesController
);

/*
| DELETE /api/admin/dynamic-sections/items/:itemId/images
|
| Expected JSON:
| {
|   "publicId": "portfolio/dynamic-sections/..."
| }
|
| The controller confirms that the image belongs to this exact item
| before removing its metadata and cleaning up the Cloudinary asset.
|
*/

adminDynamicSectionRouter.delete(
  "/items/:itemId/images",
  deleteItemImageController
);

/*
|--------------------------------------------------------------------------
| ITEM LOOKUP / UPDATE / DELETE
|--------------------------------------------------------------------------
|
| These explicit /items/:itemId routes are declared after image routes.
| HTTP methods and segment counts keep them unambiguous.
|
*/

/*
| GET /api/admin/dynamic-sections/items/:itemId
|
| Fetch one item for editing.
|
*/

adminDynamicSectionRouter.get(
  "/items/:itemId",
  getAdminItemByIdController
);

/*
| PATCH /api/admin/dynamic-sections/items/:itemId
|
| Update an item's dynamic values, links, timeline and display settings.
|
*/

adminDynamicSectionRouter.patch(
  "/items/:itemId",
  updateItemController
);

/*
| PATCH /api/admin/dynamic-sections/items/:itemId/status
|
| Update active, visible and featured status.
|
*/

adminDynamicSectionRouter.patch(
  "/items/:itemId/status",
  updateItemStatusController
);

/*
| DELETE /api/admin/dynamic-sections/items/:itemId
|
| Delete one item and its associated media through the service cleanup.
|
*/

adminDynamicSectionRouter.delete(
  "/items/:itemId",
  deleteItemController
);

/*
|--------------------------------------------------------------------------
| EXPORT ROUTERS
|--------------------------------------------------------------------------
*/

module.exports = {
  publicDynamicSectionRouter,
  adminDynamicSectionRouter,
};