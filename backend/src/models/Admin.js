const mongoose = require("mongoose");

const adminSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
      minlength: 8,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    lastLoginAt: {
      type: Date,
      default: null,
    },

    /*
     * ---------------------------------------------------------
     * LOGIN SECURITY / ACCOUNT LOCKOUT
     * ---------------------------------------------------------
     *
     * Failed login attempts are tracked in MongoDB.
     * After 4 incorrect password attempts, the account
     * will be locked for 15 minutes.
     *
     * Actual lockout enforcement is implemented atomically
     * in the login controller.
     */

    failedLoginAttempts: {
      type: Number,
      default: 0,
      min: 0,
    },

    lockUntil: {
      type: Date,
      default: null,
    },

    /*
     * ---------------------------------------------------------
     * JWT SESSION INVALIDATION
     * ---------------------------------------------------------
     *
     * Increment this value after password changes.
     * Existing JWT sessions with an older version
     * will no longer be accepted.
     */

    tokenVersion: {
      type: Number,
      default: 0,
      min: 0,
    },

    /*
     * ---------------------------------------------------------
     * PASSWORD RESET / FORGOT PASSWORD
     * ---------------------------------------------------------
     *
     * The actual OTP is never stored in the database.
     * Only its secure hash is stored.
     */

    resetOtpHash: {
      type: String,
      default: null,
    },

    resetOtpExpiresAt: {
      type: Date,
      default: null,
    },

    resetOtpAttempts: {
      type: Number,
      default: 0,
      min: 0,
    },

    resetOtpLastSentAt: {
      type: Date,
      default: null,
    },

    /*
     * ---------------------------------------------------------
     * ONE-TIME PASSWORD RESET AUTHORIZATION
     * ---------------------------------------------------------
     *
     * After successful OTP verification, the backend issues
     * a cryptographically random reset token to the client.
     *
     * Only the SHA-256 hash of that token is stored here.
     * The raw token is never stored in MongoDB.
     *
     * The token is short-lived and must be supplied to the
     * reset-password endpoint. It is consumed atomically
     * when the password is changed.
     */

    passwordResetTokenHash: {
      type: String,
      default: null,
      select: false,
    },

    passwordResetTokenExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
  },
  {
    timestamps: true,
  }
);

const Admin = mongoose.model("Admin", adminSchema);

module.exports = Admin;