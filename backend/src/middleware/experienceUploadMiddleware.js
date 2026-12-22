
const multer = require("multer");

/*
|--------------------------------------------------------------------------
| EXPERIENCE DOCUMENT CONFIGURATION
|--------------------------------------------------------------------------
|
| Experience documents/certificates can be:
|
| - JPG
| - JPEG
| - PNG
| - WEBP
| - PDF
|
| Documents are uploaded directly to Cloudinary.
| They are NOT stored on the local/server filesystem.
|
*/

const MAX_EXPERIENCE_DOCUMENT_SIZE =
  10 * 1024 * 1024; // 10 MB

const EXPERIENCE_DOCUMENT_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
];

/*
|--------------------------------------------------------------------------
| MEMORY STORAGE
|--------------------------------------------------------------------------
|
| Browser
|   ↓
| Multer memoryStorage
|   ↓
| Cloudinary
|
| No temporary file is created on the
| Render/server filesystem.
|
*/

const storage =
  multer.memoryStorage();

/*
|--------------------------------------------------------------------------
| EXPERIENCE DOCUMENT FILE FILTER
|--------------------------------------------------------------------------
*/

const experienceDocumentFileFilter = (
  req,
  file,
  callback
) => {
  if (
    !EXPERIENCE_DOCUMENT_MIME_TYPES.includes(
      file.mimetype
    )
  ) {
    return callback(
      new Error(
        "Only JPG, JPEG, PNG, WEBP, and PDF experience documents are allowed."
      )
    );
  }

  callback(null, true);
};

/*
|--------------------------------------------------------------------------
| EXPERIENCE DOCUMENT SIGNATURE VALIDATION
|--------------------------------------------------------------------------
|
| MIME type is provided by the client and cannot
| be trusted on its own.
|
| Validate the actual file buffer after Multer
| has completed reading the uploaded file.
|
*/

const hasValidExperienceDocumentSignature = (
  file
) => {
  if (
    !file ||
    !Buffer.isBuffer(file.buffer)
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
        buffer.toString("ascii", 0, 4) ===
          "RIFF" &&
        buffer.toString("ascii", 8, 12) ===
          "WEBP"
      );

    case "application/pdf":
      return (
        buffer.length >= 5 &&
        buffer.toString("ascii", 0, 5) ===
          "%PDF-"
      );

    default:
      return false;
  }
};

/*
|--------------------------------------------------------------------------
| VALIDATE UPLOADED EXPERIENCE DOCUMENTS
|--------------------------------------------------------------------------
*/

const validateExperienceDocumentSignatures = (
  req,
  res,
  next
) => {
  const files = req.file
    ? [req.file]
    : Array.isArray(req.files)
      ? req.files
      : [];

  for (const file of files) {
    if (
      !hasValidExperienceDocumentSignature(
        file
      )
    ) {
      const error = new Error(
        "The uploaded experience document content does not match its file type."
      );

      error.statusCode = 400;

      return next(error);
    }
  }

  next();
};

/*
|--------------------------------------------------------------------------
| SINGLE EXPERIENCE DOCUMENT UPLOAD
|--------------------------------------------------------------------------
|
| Expected form-data field:
|
| document
|
| One document is uploaded per request.
|
*/

const multerSingleExperienceDocument =
  multer({
    storage,

    limits: {
      fileSize:
        MAX_EXPERIENCE_DOCUMENT_SIZE,

      files: 1,
    },

    fileFilter:
      experienceDocumentFileFilter,
  }).single("document");

const uploadExperienceDocument = (
  req,
  res,
  next
) => {
  multerSingleExperienceDocument(
    req,
    res,
    (error) => {
      if (error) {
        return next(error);
      }

      validateExperienceDocumentSignatures(
        req,
        res,
        next
      );
    }
  );
};

/*
|--------------------------------------------------------------------------
| MULTIPLE EXPERIENCE DOCUMENT UPLOAD
|--------------------------------------------------------------------------
|
| Maximum 10 documents can be uploaded
| in one request.
|
| Expected form-data field:
|
| documents
|
| Single document upload remains available
| above for normal add/replace flows.
|
*/

const MAX_EXPERIENCE_DOCUMENTS_PER_REQUEST =
  10;

const multerMultipleExperienceDocuments =
  multer({
    storage,

    limits: {
      fileSize:
        MAX_EXPERIENCE_DOCUMENT_SIZE,

      files:
        MAX_EXPERIENCE_DOCUMENTS_PER_REQUEST,
    },

    fileFilter:
      experienceDocumentFileFilter,
  }).array(
    "documents",
    MAX_EXPERIENCE_DOCUMENTS_PER_REQUEST
  );

const uploadExperienceDocuments = (
  req,
  res,
  next
) => {
  multerMultipleExperienceDocuments(
    req,
    res,
    (error) => {
      if (error) {
        return next(error);
      }

      validateExperienceDocumentSignatures(
        req,
        res,
        next
      );
    }
  );
};

/*
|--------------------------------------------------------------------------
| EXPORTS
|--------------------------------------------------------------------------
*/

module.exports = {
  uploadExperienceDocument,

  uploadExperienceDocuments,

  MAX_EXPERIENCE_DOCUMENT_SIZE,

  MAX_EXPERIENCE_DOCUMENTS_PER_REQUEST,

  EXPERIENCE_DOCUMENT_MIME_TYPES,
};
