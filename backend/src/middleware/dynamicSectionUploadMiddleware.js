const multer = require("multer");

/*
|--------------------------------------------------------------------------
| DYNAMIC SECTION IMAGE UPLOAD MIDDLEWARE
|--------------------------------------------------------------------------
|
| Responsibilities:
| - Accept image uploads in memory only.
| - Enforce a 10 MB per-image limit.
| - Allow JPG/JPEG, PNG and WEBP images.
| - Validate the actual file signature after Multer receives the buffer.
| - Support both single-image and multiple-image fields.
|
| IMPORTANT:
| Every route using these upload handlers must also be protected by
| protectAdmin in dynamicSectionRoutes.js.
|
*/

const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10 MB
const MAX_IMAGE_COUNT = 10;

const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const storage = multer.memoryStorage();

const fileFilter = (req, file, callback) => {
  if (
    !ALLOWED_IMAGE_MIME_TYPES.includes(
      file.mimetype
    )
  ) {
    const error = new Error(
      "Only JPG, JPEG, PNG and WEBP images are allowed."
    );

    error.statusCode = 400;

    return callback(error);
  }

  return callback(null, true);
};

const upload = multer({
  storage,

  fileFilter,

  limits: {
    fileSize: MAX_IMAGE_SIZE,
    files: MAX_IMAGE_COUNT,
    fields: 30,
    fieldSize: 1024 * 1024,
    parts: MAX_IMAGE_COUNT + 30,
  },
});

/*
|--------------------------------------------------------------------------
| ACTUAL FILE SIGNATURE VALIDATION
|--------------------------------------------------------------------------
|
| MIME type is supplied by the client and must not be trusted alone.
| These checks verify the file's binary header against its declared MIME.
|
*/

const getDetectedImageMimeType = (buffer) => {
  if (!Buffer.isBuffer(buffer)) {
    return null;
  }

  // JPEG: FF D8 FF
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // WEBP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
};

const validateUploadedFileSignature = (file) => {
  const detectedMimeType =
    getDetectedImageMimeType(file.buffer);

  if (!detectedMimeType) {
    const error = new Error(
      `${file.originalname || "Uploaded file"} is not a valid JPG, PNG or WEBP image.`
    );

    error.statusCode = 400;

    throw error;
  }

  if (detectedMimeType !== file.mimetype) {
    const error = new Error(
      `${file.originalname || "Uploaded file"} has a file-content type that does not match its declared MIME type.`
    );

    error.statusCode = 400;

    throw error;
  }
};

/*
|--------------------------------------------------------------------------
| MULTER ERROR RESPONSE
|--------------------------------------------------------------------------
*/

const getUploadErrorResponse = (error) => {
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return {
        statusCode: 413,
        message: "Each image must be 10 MB or smaller.",
      };
    }

    if (error.code === "LIMIT_FILE_COUNT") {
      return {
        statusCode: 400,
        message: `A maximum of ${MAX_IMAGE_COUNT} images can be uploaded at once.`,
      };
    }

    if (error.code === "LIMIT_UNEXPECTED_FILE") {
      return {
        statusCode: 400,
        message: "Unexpected image field or too many uploaded images.",
      };
    }

    return {
      statusCode: 400,
      message: error.message || "Invalid image upload request.",
    };
  }

  return {
    statusCode:
      Number.isInteger(error.statusCode) &&
      error.statusCode >= 400 &&
      error.statusCode <= 599
        ? error.statusCode
        : 400,

    message:
      error.message ||
      "Unable to process the uploaded image.",
  };
};

/*
|--------------------------------------------------------------------------
| UPLOAD WRAPPER
|--------------------------------------------------------------------------
|
| Runs the selected Multer handler, then validates the real file signature.
| Invalid uploads are rejected before reaching the controller/Cloudinary.
|
*/

const runImageUpload = (multerHandler) => {
  return (req, res, next) => {
    multerHandler(req, res, (uploadError) => {
      if (uploadError) {
        const response =
          getUploadErrorResponse(uploadError);

        return res.status(response.statusCode).json({
          success: false,
          message: response.message,
        });
      }

      try {
        const uploadedFiles = req.file
          ? [req.file]
          : Array.isArray(req.files)
            ? req.files
            : [];

        if (!uploadedFiles.length) {
          const error = new Error(
            "Please select at least one image to upload."
          );

          error.statusCode = 400;

          throw error;
        }

        for (const file of uploadedFiles) {
          validateUploadedFileSignature(file);
        }

        return next();
      } catch (error) {
        const response =
          getUploadErrorResponse(error);

        return res.status(response.statusCode).json({
          success: false,
          message: response.message,
        });
      }
    });
  };
};

/*
|--------------------------------------------------------------------------
| EXPORTED UPLOAD HANDLERS
|--------------------------------------------------------------------------
|
| Single:
| router.post("/...", uploadDynamicSectionImage, controller);
| FormData field name: image
|
| Multiple:
| router.post("/...", uploadDynamicSectionImages, controller);
| FormData field name: images
|
*/

const uploadDynamicSectionImage = runImageUpload(
  upload.single("image")
);

const uploadDynamicSectionImages = runImageUpload(
  upload.array("images", MAX_IMAGE_COUNT)
);

module.exports = {
  MAX_IMAGE_SIZE,
  MAX_IMAGE_COUNT,
  ALLOWED_IMAGE_MIME_TYPES,
  getDetectedImageMimeType,
  uploadDynamicSectionImage,
  uploadDynamicSectionImages,
};