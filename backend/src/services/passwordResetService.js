const crypto = require("crypto");
const Admin = require("../models/Admin");

const {
  generateOtp,
  hashOtp,
  verifyOtp,
  getOtpExpiryTime,
  isOtpExpired,
} = require("../utils/otpUtils");

const PASSWORD_RESET_TOKEN_TTL_MS = 10 * 60 * 1000;

const hashPasswordResetToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

/*
|--------------------------------------------------------------------------
| Configuration
|--------------------------------------------------------------------------
*/

const MAX_OTP_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_SECONDS = 60;

/*
|--------------------------------------------------------------------------
| Find Active Admin
|--------------------------------------------------------------------------
*/

const findActiveAdminByEmail = async (email) => {
  if (!email) {
    return null;
  }

  const normalizedEmail = email.trim().toLowerCase();

  return Admin.findOne({
    email: normalizedEmail,
    isActive: true,
  });
};

/*
|--------------------------------------------------------------------------
| Check OTP Resend Cooldown
|--------------------------------------------------------------------------
*/

const getRemainingResendSeconds = (lastSentAt) => {
  if (!lastSentAt) {
    return 0;
  }

  const lastSentTime = new Date(lastSentAt).getTime();

  if (Number.isNaN(lastSentTime)) {
    return 0;
  }

  const elapsedSeconds = Math.floor(
    (Date.now() - lastSentTime) / 1000
  );

  const remainingSeconds =
    OTP_RESEND_COOLDOWN_SECONDS - elapsedSeconds;

  return Math.max(0, remainingSeconds);
};

/*
|--------------------------------------------------------------------------
| Create Password Reset OTP
|--------------------------------------------------------------------------
|
| Generates a new OTP, hashes it and stores only the hash.
|
*/

const createPasswordResetOtp = async (admin) => {
  if (!admin || !admin._id) {
    throw new Error("Admin account not found");
  }

  const remainingSeconds = getRemainingResendSeconds(
    admin.resetOtpLastSentAt
  );

  if (remainingSeconds > 0) {
    const error = new Error(
      `Please wait ${remainingSeconds} seconds before requesting another OTP.`
    );

    error.code = "OTP_RESEND_COOLDOWN";
    error.remainingSeconds = remainingSeconds;

    throw error;
  }

  const otp = generateOtp();
  const otpHash = await hashOtp(otp);
  const otpExpiresAt = getOtpExpiryTime();
  const now = new Date();

  /*
   * Atomically claim the resend window.
   *
   * This prevents simultaneous requests from generating
   * and sending multiple OTPs within the cooldown period.
   */

  const cooldownCutoff = new Date(
    now.getTime() -
      OTP_RESEND_COOLDOWN_SECONDS * 1000
  );

  const updateResult = await Admin.updateOne(
    {
      _id: admin._id,
      isActive: true,
      $or: [
        {
          resetOtpLastSentAt: null,
        },
        {
          resetOtpLastSentAt: {
            $exists: false,
          },
        },
        {
          resetOtpLastSentAt: {
            $lte: cooldownCutoff,
          },
        },
      ],
    },
    {
      $set: {
        resetOtpHash: otpHash,
        resetOtpExpiresAt: otpExpiresAt,
        resetOtpAttempts: 0,
        resetOtpLastSentAt: now,
        passwordResetTokenHash: null,
        passwordResetTokenExpiresAt: null,
      },
    }
  );

  if (updateResult.matchedCount === 0) {
    const latestAdmin = await Admin.findById(
      admin._id
    ).select("isActive resetOtpLastSentAt");

    if (!latestAdmin || !latestAdmin.isActive) {
      throw new Error("Admin account not found");
    }

    const latestRemainingSeconds =
      getRemainingResendSeconds(
        latestAdmin.resetOtpLastSentAt
      );

    if (latestRemainingSeconds > 0) {
      const error = new Error(
        `Please wait ${latestRemainingSeconds} seconds before requesting another OTP.`
      );

      error.code = "OTP_RESEND_COOLDOWN";
      error.remainingSeconds = latestRemainingSeconds;

      throw error;
    }

    throw new Error(
      "Unable to generate OTP. Please try again."
    );
  }

  return {
    otp,
    expiresAt: otpExpiresAt,
  };
};

/*
|--------------------------------------------------------------------------
| Verify Password Reset OTP
|--------------------------------------------------------------------------
*/

const verifyPasswordResetOtp = async (
  admin,
  enteredOtp
) => {
  if (!admin || !admin._id) {
    throw new Error("Admin account not found");
  }

  if (typeof enteredOtp !== "string" && typeof enteredOtp !== "number") {
    const error = new Error("OTP is required.");
    error.code = "OTP_REQUIRED";
    throw error;
  }

  const normalizedOtp = String(enteredOtp).trim();

  /*
   * OTP must contain exactly 6 digits.
   */

  if (!/^\d{6}$/.test(normalizedOtp)) {
    const error = new Error(
      "OTP must be a valid 6-digit number."
    );

    error.code = "INVALID_OTP_FORMAT";
    throw error;
  }

  /*
   * Check whether an OTP exists.
   */

  if (!admin.resetOtpHash || !admin.resetOtpExpiresAt) {
    const error = new Error(
      "No active OTP found. Please request a new OTP."
    );

    error.code = "OTP_NOT_FOUND";
    throw error;
  }

  /*
   * Expired OTPs are invalidated without resetting the resend
   * timestamp, so the 60-second cooldown cannot be bypassed.
   */

  if (isOtpExpired(admin.resetOtpExpiresAt)) {
    await Admin.updateOne(
      {
        _id: admin._id,
        resetOtpHash: admin.resetOtpHash,
      },
      {
        $set: {
          resetOtpHash: null,
          resetOtpExpiresAt: null,
          resetOtpAttempts: 0,
          passwordResetTokenHash: null,
          passwordResetTokenExpiresAt: null,
        },
      }
    );

    const error = new Error(
      "Your OTP has expired. Please request a new OTP."
    );

    error.code = "OTP_EXPIRED";
    throw error;
  }

  /*
   * Check maximum attempts.
   */

  if (admin.resetOtpAttempts >= MAX_OTP_ATTEMPTS) {
    await Admin.updateOne(
      {
        _id: admin._id,
        resetOtpHash: admin.resetOtpHash,
      },
      {
        $set: {
          resetOtpHash: null,
          resetOtpExpiresAt: null,
          resetOtpAttempts: 0,
          passwordResetTokenHash: null,
          passwordResetTokenExpiresAt: null,
        },
      }
    );

    const error = new Error(
      "Too many incorrect OTP attempts. Please request a new OTP."
    );

    error.code = "OTP_MAX_ATTEMPTS";
    throw error;
  }

  const isValidOtp = await verifyOtp(
    normalizedOtp,
    admin.resetOtpHash
  );

  /*
   * Incorrect OTP
   */

  if (!isValidOtp) {
    /*
     * Increment attempts atomically only while the same OTP
     * is active, unexpired and below the maximum attempt limit.
     */

    const updatedAdmin = await Admin.findOneAndUpdate(
      {
        _id: admin._id,
        isActive: true,
        resetOtpHash: admin.resetOtpHash,
        resetOtpExpiresAt: {
          $gt: new Date(),
        },
        resetOtpAttempts: {
          $lt: MAX_OTP_ATTEMPTS,
        },
      },
      {
        $inc: {
          resetOtpAttempts: 1,
        },
      },
      {
        new: true,
        projection: {
          resetOtpAttempts: 1,
        },
      }
    );

    if (!updatedAdmin) {
      const latestAdmin = await Admin.findById(
        admin._id
      ).select(
        "isActive resetOtpHash resetOtpExpiresAt resetOtpAttempts"
      );

      if (
        !latestAdmin ||
        !latestAdmin.isActive ||
        !latestAdmin.resetOtpHash ||
        !latestAdmin.resetOtpExpiresAt
      ) {
        const error = new Error(
          "No active OTP found. Please request a new OTP."
        );

        error.code = "OTP_NOT_FOUND";
        throw error;
      }

      if (isOtpExpired(latestAdmin.resetOtpExpiresAt)) {
        await Admin.updateOne(
          {
            _id: admin._id,
            resetOtpHash: latestAdmin.resetOtpHash,
          },
          {
            $set: {
              resetOtpHash: null,
              resetOtpExpiresAt: null,
              resetOtpAttempts: 0,
              passwordResetTokenHash: null,
              passwordResetTokenExpiresAt: null,
            },
          }
        );

        const error = new Error(
          "Your OTP has expired. Please request a new OTP."
        );

        error.code = "OTP_EXPIRED";
        throw error;
      }

      if (
        latestAdmin.resetOtpAttempts >= MAX_OTP_ATTEMPTS
      ) {
        await Admin.updateOne(
          {
            _id: admin._id,
            resetOtpHash: latestAdmin.resetOtpHash,
          },
          {
            $set: {
              resetOtpHash: null,
              resetOtpExpiresAt: null,
              resetOtpAttempts: 0,
              passwordResetTokenHash: null,
              passwordResetTokenExpiresAt: null,
            },
          }
        );

        const error = new Error(
          "Too many incorrect OTP attempts. Please request a new OTP."
        );

        error.code = "OTP_MAX_ATTEMPTS";
        throw error;
      }

      const error = new Error(
        "Your OTP has changed. Please use the latest OTP."
      );

      error.code = "OTP_CHANGED";
      throw error;
    }

    const attemptsRemaining = Math.max(
      0,
      MAX_OTP_ATTEMPTS - updatedAdmin.resetOtpAttempts
    );

    /*
     * Invalidate OTP immediately after the final unsuccessful attempt.
     */

    if (updatedAdmin.resetOtpAttempts >= MAX_OTP_ATTEMPTS) {
      await Admin.updateOne(
        {
          _id: admin._id,
          resetOtpHash: admin.resetOtpHash,
        },
        {
          $set: {
            resetOtpHash: null,
            resetOtpExpiresAt: null,
            resetOtpAttempts: 0,
            passwordResetTokenHash: null,
            passwordResetTokenExpiresAt: null,
          },
        }
      );
    }

    const error = new Error(
      attemptsRemaining > 0
        ? `Incorrect OTP. ${attemptsRemaining} attempt(s) remaining.`
        : "Too many incorrect OTP attempts. Please request a new OTP."
    );

    error.code =
      attemptsRemaining > 0
        ? "INVALID_OTP"
        : "OTP_MAX_ATTEMPTS";

    error.attemptsRemaining = attemptsRemaining;
    throw error;
  }

  /*
   * Successful OTP verification.
   *
   * Create a cryptographically random, short-lived, one-time reset
   * token. Only its SHA-256 hash is stored in the database.
   */

  const resetToken = crypto.randomBytes(32).toString("hex");
  const resetTokenHash = hashPasswordResetToken(resetToken);
  const verifiedAt = new Date();
  const resetTokenExpiresAt = new Date(
    verifiedAt.getTime() + PASSWORD_RESET_TOKEN_TTL_MS
  );

  const verificationResult = await Admin.updateOne(
    {
      _id: admin._id,
      isActive: true,
      resetOtpHash: admin.resetOtpHash,
      resetOtpExpiresAt: {
        $gt: verifiedAt,
      },
      resetOtpAttempts: {
        $lt: MAX_OTP_ATTEMPTS,
      },
    },
    {
      $set: {
        resetOtpHash: null,
        resetOtpExpiresAt: null,
        resetOtpAttempts: 0,
        passwordResetTokenHash: resetTokenHash,
        passwordResetTokenExpiresAt: resetTokenExpiresAt,
      },
    }
  );

  if (verificationResult.matchedCount === 0) {
    const error = new Error(
      "Your OTP is no longer valid. Please request a new OTP."
    );

    error.code = "OTP_NOT_FOUND";
    throw error;
  }

  return {
    success: true,
    resetToken,
    expiresAt: resetTokenExpiresAt,
  };
};

/*
|--------------------------------------------------------------------------
| Clear Password Reset State
|--------------------------------------------------------------------------
*/

const clearPasswordResetState = async (admin) => {
  if (!admin || !admin._id) {
    return;
  }

  /*
   * Keep resetOtpLastSentAt intact. Clearing it after an email
   * delivery failure or OTP invalidation would bypass the resend
   * cooldown and permit repeated email requests.
   */

  await Admin.updateOne(
    {
      _id: admin._id,
    },
    {
      $set: {
        resetOtpHash: null,
        resetOtpExpiresAt: null,
        resetOtpAttempts: 0,
        passwordResetTokenHash: null,
        passwordResetTokenExpiresAt: null,
      },
    }
  );
};

/*
|--------------------------------------------------------------------------
| Exports
|--------------------------------------------------------------------------
*/

module.exports = {
  MAX_OTP_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
  findActiveAdminByEmail,
  getRemainingResendSeconds,
  createPasswordResetOtp,
  verifyPasswordResetOtp,
  hashPasswordResetToken,
  PASSWORD_RESET_TOKEN_TTL_MS,
  clearPasswordResetState,
};