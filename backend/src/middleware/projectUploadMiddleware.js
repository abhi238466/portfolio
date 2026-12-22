const multer = require("multer");

/*
|--------------------------------------------------------------------------
| PROJECT IMAGE CONFIGURATION
|--------------------------------------------------------------------------
*/

const MAX_PROJECT_IMAGE_SIZE =
  10 * 1024 * 1024; // 10 MB

const PROJECT_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

/*
|--------------------------------------------------------------------------
| MEMORY STORAGE
|--------------------------------------------------------------------------
|
| Project images server ke filesystem par store nahi hongi.
|
| File browser se:
|
| Browser
|   ↓
| Multer memoryStorage
|   ↓
| Cloudinary
|
*/

const storage =
  multer.memoryStorage();

/*
|--------------------------------------------------------------------------
| PROJECT IMAGE FILE FILTER
|--------------------------------------------------------------------------
*/

const projectImageFileFilter = (
  req,
  file,
  callback
) => {
  if (
    !PROJECT_IMAGE_MIME_TYPES.includes(
      file.mimetype
    )
  ) {
    return callback(
      new Error(
        "Only JPG, JPEG, PNG, and WEBP project images are allowed."
      )
    );
  }

  callback(null, true);
};

/*
|--------------------------------------------------------------------------
| PROJECT IMAGE SIGNATURE VALIDATION
|--------------------------------------------------------------------------
|
| Browser se milne wala file.mimetype client-controlled hota hai.
| Isliye upload ke baad actual file buffer ka signature bhi verify
| kiya jata hai. Is validation ke liye koi extra package required nahi hai.
|
*/

const getProjectImageMimeType = (
  buffer
) => {
  if (
    !Buffer.isBuffer(buffer) ||
    buffer.length < 12
  ) {
    return null;
  }

  /*
  |--------------------------------------------------------------------------
  | JPEG SIGNATURE
  |--------------------------------------------------------------------------
  */

  if (
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }

  /*
  |--------------------------------------------------------------------------
  | PNG SIGNATURE
  |--------------------------------------------------------------------------
  */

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

  /*
  |--------------------------------------------------------------------------
  | WEBP SIGNATURE
  |--------------------------------------------------------------------------
  */

  if (
    buffer.toString("ascii", 0, 4) ===
      "RIFF" &&
    buffer.toString("ascii", 8, 12) ===
      "WEBP"
  ) {
    return "image/webp";
  }

  return null;
};

/*
|--------------------------------------------------------------------------
| PROJECT IMAGE VALIDATION
|--------------------------------------------------------------------------
*/

const validateProjectImageFile = (
  file
) => {
  const detectedMimeType =
    getProjectImageMimeType(
      file?.buffer
    );

  if (
    !detectedMimeType ||
    detectedMimeType !== file.mimetype
  ) {
    const error =
      new Error(
        "The uploaded file content does not match a supported image format."
      );

    error.statusCode = 400;

    throw error;
  }
};

/*
|--------------------------------------------------------------------------
| SINGLE PROJECT IMAGE UPLOAD
|--------------------------------------------------------------------------
|
| Expected form-data field:
|
| image
|
*/

const projectImageUploadParser =
  multer({
    storage,

    limits: {
      fileSize:
        MAX_PROJECT_IMAGE_SIZE,

      files: 1,
    },

    fileFilter:
      projectImageFileFilter,
  }).single("image");

const uploadProjectImage = (
  req,
  res,
  next
) => {
  projectImageUploadParser(
    req,
    res,
    (error) => {
      if (error) {
        return next(error);
      }

      try {
        if (req.file) {
          validateProjectImageFile(
            req.file
          );
        }

        return next();
      } catch (validationError) {
        return next(validationError);
      }
    }
  );
};

/*
|--------------------------------------------------------------------------
| MULTIPLE PROJECT IMAGE UPLOAD
|--------------------------------------------------------------------------
|
| Maximum 20 images can be uploaded in one request.
|
| Expected form-data field:
|
| images
|
| NOTE:
| This is provided for the future gallery/bulk-upload flow.
| Single image upload remains available above.
|
*/

const MAX_PROJECT_IMAGES_PER_REQUEST = 20;

const projectImagesUploadParser =
  multer({
    storage,

    limits: {
      fileSize:
        MAX_PROJECT_IMAGE_SIZE,

      files:
        MAX_PROJECT_IMAGES_PER_REQUEST,
    },

    fileFilter:
      projectImageFileFilter,
  }).array(
    "images",
    MAX_PROJECT_IMAGES_PER_REQUEST
  );

const uploadProjectImages = (
  req,
  res,
  next
) => {
  projectImagesUploadParser(
    req,
    res,
    (error) => {
      if (error) {
        return next(error);
      }

      try {
        if (
          Array.isArray(req.files)
        ) {
          for (
            const file
            of req.files
          ) {
            validateProjectImageFile(
              file
            );
          }
        }

        return next();
      } catch (validationError) {
        return next(validationError);
      }
    }
  );
};

/*
|--------------------------------------------------------------------------
| EXPORTS
|--------------------------------------------------------------------------
*/

module.exports = {
  uploadProjectImage,
  uploadProjectImages,

  MAX_PROJECT_IMAGE_SIZE,
  MAX_PROJECT_IMAGES_PER_REQUEST,

  PROJECT_IMAGE_MIME_TYPES,
};