
const multer = require("multer");

/*
|--------------------------------------------------------------------------
| Upload Limits
|--------------------------------------------------------------------------
*/

const MAX_PROFILE_PHOTO_SIZE =
  10 * 1024 * 1024; // 10 MB

const MAX_RESUME_SIZE =
  10 * 1024 * 1024; // 10 MB

/*
|--------------------------------------------------------------------------
| Allowed MIME Types
|--------------------------------------------------------------------------
*/

const PROFILE_PHOTO_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const RESUME_MIME_TYPES = [
  "application/pdf",
];

/*
|--------------------------------------------------------------------------
| Memory Storage
|--------------------------------------------------------------------------
|
| Files remain in memory as buffers.
| They are NOT permanently stored on the
| Render/server filesystem.
|
*/

const storage =
  multer.memoryStorage();

/*
|--------------------------------------------------------------------------
| Profile Photo File Filter
|--------------------------------------------------------------------------
*/

const profilePhotoFileFilter = (
  req,
  file,
  callback
) => {
  if (
    !PROFILE_PHOTO_MIME_TYPES.includes(
      file.mimetype
    )
  ) {
    return callback(
      new Error(
        "Only JPG, JPEG, PNG, and WEBP profile photos are allowed."
      )
    );
  }

  callback(null, true);
};

/*
|--------------------------------------------------------------------------
| Resume File Filter
|--------------------------------------------------------------------------
*/

const resumeFileFilter = (
  req,
  file,
  callback
) => {
  if (
    !RESUME_MIME_TYPES.includes(
      file.mimetype
    )
  ) {
    return callback(
      new Error(
        "Only PDF resume files are allowed."
      )
    );
  }

  callback(null, true);
};

/*
|--------------------------------------------------------------------------
| File Signature Validation
|--------------------------------------------------------------------------
*/

const hasValidFileSignature = (
  file
) => {
  if (
    !file ||
    !Buffer.isBuffer(file.buffer) ||
    file.buffer.length === 0
  ) {
    return false;
  }

  const buffer = file.buffer;

  switch (file.mimetype) {
    case "image/jpeg":
      return (
        buffer.length >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
      );

    case "image/png":
      return (
        buffer.length >= 8 &&
        buffer.subarray(0, 8).equals(
          Buffer.from([
            0x89,
            0x50,
            0x4e,
            0x47,
            0x0d,
            0x0a,
            0x1a,
            0x0a,
          ])
        )
      );

    case "image/webp":
      return (
        buffer.length >= 12 &&
        buffer.toString(
          "ascii",
          0,
          4
        ) === "RIFF" &&
        buffer.toString(
          "ascii",
          8,
          12
        ) === "WEBP"
      );

    case "application/pdf":
      return (
        buffer.length >= 5 &&
        buffer.toString(
          "ascii",
          0,
          5
        ) === "%PDF-"
      );

    default:
      return false;
  }
};

/*
|--------------------------------------------------------------------------
| Validated Upload Middleware
|--------------------------------------------------------------------------
*/

const createValidatedUpload = (
  uploadMiddleware
) => {
  return (
    req,
    res,
    next
  ) => {
    uploadMiddleware(
      req,
      res,
      (error) => {
        if (error) {
          return next(error);
        }

        if (!req.file) {
          return next();
        }

        if (
          !hasValidFileSignature(
            req.file
          )
        ) {
          const validationError =
            new Error(
              "Uploaded file content does not match the allowed file type."
            );

          validationError.statusCode = 400;
          validationError.code =
            "INVALID_FILE_SIGNATURE";

          return next(
            validationError
          );
        }

        next();
      }
    );
  };
};

/*
|--------------------------------------------------------------------------
| Profile Photo Upload
|--------------------------------------------------------------------------
*/

const uploadProfilePhoto =
  createValidatedUpload(
    multer({
      storage,

      limits: {
        fileSize:
          MAX_PROFILE_PHOTO_SIZE,

        files: 1,
      },

      fileFilter:
        profilePhotoFileFilter,
    }).single(
      "profilePhoto"
    )
  );

/*
|--------------------------------------------------------------------------
| Resume Upload
|--------------------------------------------------------------------------
*/

const uploadResume =
  createValidatedUpload(
    multer({
      storage,

      limits: {
        fileSize:
          MAX_RESUME_SIZE,

        files: 1,
      },

      fileFilter:
        resumeFileFilter,
    }).single(
      "resume"
    )
  );

/*
|--------------------------------------------------------------------------
| Exports
|--------------------------------------------------------------------------
*/

module.exports = {
  uploadProfilePhoto,

  uploadResume,

  MAX_PROFILE_PHOTO_SIZE,

  MAX_RESUME_SIZE,

  PROFILE_PHOTO_MIME_TYPES,

  RESUME_MIME_TYPES,
};
