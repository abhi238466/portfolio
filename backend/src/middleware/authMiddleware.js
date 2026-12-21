const jwt = require("jsonwebtoken");
const Admin = require("../models/Admin");

const protectAdmin = async (req, res, next) => {
  try {
    const token = req.cookies?.portfolio_admin_token;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "🔒 Please log in to access the admin panel.",
      });
    }

    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET is not configured.");

      return res.status(500).json({
        success: false,
        message: "⚠️ Authentication service is not configured correctly.",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (
      !decoded?.sub ||
      decoded.role !== "admin" ||
      !/^[a-f\d]{24}$/i.test(decoded.sub)
    ) {
      return res.status(401).json({
        success: false,
        message: "🔐 Your admin session is invalid. Please log in again.",
      });
    }

    const admin = await Admin.findById(decoded.sub).select(
      "isActive tokenVersion"
    );

    if (!admin || !admin.isActive) {
      return res.status(401).json({
        success: false,
        message: "🔐 Your admin account is inactive or no longer exists.",
      });
    }

    const tokenVersion = decoded.tokenVersion ?? 0;
    const adminTokenVersion = admin.tokenVersion ?? 0;

    if (tokenVersion !== adminTokenVersion) {
      return res.status(401).json({
        success: false,
        message: "🔐 Your admin session is invalid. Please log in again.",
      });
    }

    req.admin = {
      id: admin._id.toString(),
      role: decoded.role,
    };

    return next();
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        success: false,
        message: "⏰ Your admin session has expired. Please log in again.",
      });
    }

    if (
      error.name === "JsonWebTokenError" ||
      error.name === "NotBeforeError"
    ) {
      return res.status(401).json({
        success: false,
        message: "🔐 Your admin session is invalid. Please log in again.",
      });
    }

    console.error("Admin authentication error:", error);

    return res.status(500).json({
      success: false,
      message: "⚠️ Unable to verify your admin session.",
    });
  }
};

module.exports = {
  protectAdmin,
};