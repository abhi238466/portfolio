const multer = require("multer");

/*
|--------------------------------------------------------------------------
| Storage Configuration
|--------------------------------------------------------------------------
*/

const storage = multer.memoryStorage();

/*
|--------------------------------------------------------------------------
| Allowed File Types
|--------------------------------------------------------------------------
*/

const allowedMimeTypes = [
  "application/pdf",

  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
];

/*
|--------------------------------------------------------------------------
| File Filter
|--------------------------------------------------------------------------
*/

const fileFilter = (req, file, cb) => {
  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new Error(
        "Invalid file type. Only PDF, JPG, JPEG, PNG and WEBP files are allowed."
      ),
      false
    );
  }
};

/*
|--------------------------------------------------------------------------
| File Signature Validation
|--------------------------------------------------------------------------
|
| The MIME type is supplied by the client and cannot be trusted alone.
| Check the uploaded file's actual buffer before passing it to the
| certification controller and Cloudinary.
|
*/

const hasValidCertificationDocumentSignature = (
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
    case "image/jpg":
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
| Certification Document Upload
|--------------------------------------------------------------------------
|
| Keep the existing .single("document") route interface unchanged.
| Multer first reads the file into memory; signature validation then
| runs before the request reaches the certification controller.
|
*/

const certificationDocumentUpload = {
  single: (fieldName) => {
    const uploadSingle =
      multer({
        storage,

        limits: {
          fileSize: 10 * 1024 * 1024,

          files: 1,
        },

        fileFilter,
      }).single(fieldName);

    return (req, res, next) => {
      uploadSingle(
        req,
        res,
        (error) => {
          if (error) {
            return next(error);
          }

          if (
            req.file &&
            !hasValidCertificationDocumentSignature(
              req.file
            )
          ) {
            const signatureError = new Error(
              "The uploaded certification document content does not match its file type."
            );

            signatureError.statusCode = 400;

            return next(signatureError);
          }

          next();
        }
      );
    };
  },
};

/*
|--------------------------------------------------------------------------
| Export
|--------------------------------------------------------------------------
*/

module.exports = {
  certificationDocumentUpload,
};