const rateLimit = require("express-rate-limit");

/*
|--------------------------------------------------------------------------
| Admin Login Rate Limiter
|--------------------------------------------------------------------------
|
| Purpose:
| Protect the admin login endpoint against:
|
| - Brute-force password attacks
| - Automated login attempts
| - Repeated requests from the same IP
| - Credential stuffing attempts
|
| Configuration:
| - Maximum 5 login requests
| - Within a 15-minute window
| - After the limit is reached, the client must wait
|   until the current window expires.
|
|--------------------------------------------------------------------------
*/

const adminLoginRateLimiter = rateLimit({
  /*
  |--------------------------------------------------------------------------
  | Time Window
  |--------------------------------------------------------------------------
  |
  | 15 minutes = 15 × 60 × 1000 milliseconds
  |
  */

  windowMs: 15 * 60 * 1000,

  /*
  |--------------------------------------------------------------------------
  | Maximum Requests
  |--------------------------------------------------------------------------
  |
  | A maximum of 5 login requests are allowed from
  | the same IP during the configured time window.
  |
  */

  limit: 5,

  /*
  |--------------------------------------------------------------------------
  | Standard Rate Limit Headers
  |--------------------------------------------------------------------------
  |
  | Sends standard RateLimit headers to the client.
  |
  */

  standardHeaders: "draft-8",

  /*
  |--------------------------------------------------------------------------
  | Disable Legacy Headers
  |--------------------------------------------------------------------------
  */

  legacyHeaders: false,

  /*
  |--------------------------------------------------------------------------
  | Skip Successful Requests
  |--------------------------------------------------------------------------
  |
  | IMPORTANT:
  |
  | We don't want successful login attempts to consume
  | the complete security allowance.
  |
  | Only failed/repeated login requests should contribute
  | toward the protection mechanism.
  |
  | This value will be controlled by the route response
  | status through the request context.
  |
  */

  skipSuccessfulRequests: true,

  /*
  |--------------------------------------------------------------------------
  | Custom Rate Limit Handler
  |--------------------------------------------------------------------------
  |
  | This runs when the configured request limit is reached.
  |
  | We calculate the exact remaining wait time from the
  | rate-limit reset timestamp.
  |
  */

  handler: (req, res) => {
    const resetTime = req.rateLimit?.resetTime;

    let retryAfterSeconds = 15 * 60;

    if (resetTime) {
      const remainingMilliseconds =
        new Date(resetTime).getTime() - Date.now();

      retryAfterSeconds = Math.max(
        1,
        Math.ceil(remainingMilliseconds / 1000)
      );
    }

    /*
    |--------------------------------------------------------------------------
    | Convert Remaining Seconds
    |--------------------------------------------------------------------------
    */

    const remainingMinutes = Math.floor(
      retryAfterSeconds / 60
    );

    const remainingSeconds =
      retryAfterSeconds % 60;

    /*
    |--------------------------------------------------------------------------
    | Human-Friendly Retry Message
    |--------------------------------------------------------------------------
    */

    let retryMessage;

    if (remainingMinutes > 0) {
      retryMessage = `Please try again in ${remainingMinutes} minute${
        remainingMinutes !== 1 ? "s" : ""
      }${
        remainingSeconds > 0
          ? ` ${remainingSeconds} second${
              remainingSeconds !== 1 ? "s" : ""
            }`
          : ""
      }.`;
    } else {
      retryMessage = `Please try again in ${remainingSeconds} second${
        remainingSeconds !== 1 ? "s" : ""
      }.`;
    }

    /*
    |--------------------------------------------------------------------------
    | Response
    |--------------------------------------------------------------------------
    */

    return res.status(429).json({
      success: false,

      code: "ADMIN_LOGIN_RATE_LIMITED",

      message:
        `🛡️ Too many unsuccessful login attempts. ${retryMessage}`,

      retryAfterSeconds,

      retryAfter: new Date(
        Date.now() + retryAfterSeconds * 1000
      ).toISOString(),
    });
  },

  /*
  |--------------------------------------------------------------------------
  | General Message
  |--------------------------------------------------------------------------
  */

  message: {
    success: false,

    code: "ADMIN_LOGIN_RATE_LIMITED",

    message:
      "🛡️ Too many unsuccessful login attempts. Please try again later.",
  },
});

/*
|--------------------------------------------------------------------------
| Admin Password Reset Rate Limiter Factory
|--------------------------------------------------------------------------
|
| Purpose:
| Apply independent IP-based rate limits to sensitive
| password recovery endpoints.
|
| Each limiter created below has its own counter and
| time window. Successful requests are counted as well
| so repeated OTP/email requests cannot bypass the limit.
|
|--------------------------------------------------------------------------
*/

const createPasswordResetRateLimiter = ({
  windowMs,
  limit,
  code,
  message,
}) => {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,

    handler: (req, res) => {
      const resetTime = req.rateLimit?.resetTime;

      let retryAfterSeconds = Math.ceil(windowMs / 1000);

      if (resetTime) {
        const remainingMilliseconds =
          new Date(resetTime).getTime() - Date.now();

        retryAfterSeconds = Math.max(
          1,
          Math.ceil(remainingMilliseconds / 1000)
        );
      }

      const remainingMinutes = Math.floor(
        retryAfterSeconds / 60
      );

      const remainingSeconds =
        retryAfterSeconds % 60;

      let retryMessage;

      if (remainingMinutes > 0) {
        retryMessage = `Please try again in ${remainingMinutes} minute${
          remainingMinutes !== 1 ? "s" : ""
        }${
          remainingSeconds > 0
            ? ` ${remainingSeconds} second${
                remainingSeconds !== 1 ? "s" : ""
              }`
            : ""
        }.`;
      } else {
        retryMessage = `Please try again in ${remainingSeconds} second${
          remainingSeconds !== 1 ? "s" : ""
        }.`;
      }

      res.set("Retry-After", String(retryAfterSeconds));

      return res.status(429).json({
        success: false,
        code,
        message: `${message} ${retryMessage}`,
        retryAfterSeconds,
        retryAfter: new Date(
          Date.now() + retryAfterSeconds * 1000
        ).toISOString(),
      });
    },

    message: {
      success: false,
      code,
      message,
    },
  });
};

/*
|--------------------------------------------------------------------------
| Admin Forgot Password Rate Limiter
|--------------------------------------------------------------------------
|
| Maximum 3 requests from the same IP within 15 minutes.
| Successful requests are counted to reduce OTP/email abuse.
|
|--------------------------------------------------------------------------
*/

const adminForgotPasswordRateLimiter =
  createPasswordResetRateLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 3,
    code: "ADMIN_FORGOT_PASSWORD_RATE_LIMITED",
    message:
      "🛡️ Too many password recovery requests. Please try again later.",
  });

/*
|--------------------------------------------------------------------------
| Admin Verify OTP Rate Limiter
|--------------------------------------------------------------------------
|
| Maximum 5 OTP verification requests from the same IP
| within 10 minutes. Successful and unsuccessful requests
| are counted by this IP-based limiter.
|
|--------------------------------------------------------------------------
*/

const adminVerifyOtpRateLimiter =
  createPasswordResetRateLimiter({
    windowMs: 10 * 60 * 1000,
    limit: 5,
    code: "ADMIN_VERIFY_OTP_RATE_LIMITED",
    message:
      "🛡️ Too many OTP verification requests. Please try again later.",
  });

/*
|--------------------------------------------------------------------------
| Admin Reset Password Rate Limiter
|--------------------------------------------------------------------------
|
| Maximum 5 password reset requests from the same IP
| within 15 minutes.
|
|--------------------------------------------------------------------------
*/

const adminResetPasswordRateLimiter =
  createPasswordResetRateLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    code: "ADMIN_RESET_PASSWORD_RATE_LIMITED",
    message:
      "🛡️ Too many password reset requests. Please try again later.",
  });

/*
|--------------------------------------------------------------------------
| Export Middleware
|--------------------------------------------------------------------------
*/

module.exports = {
  adminLoginRateLimiter,
  adminForgotPasswordRateLimiter,
  adminVerifyOtpRateLimiter,
  adminResetPasswordRateLimiter,
};