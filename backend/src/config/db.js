
const mongoose = require("mongoose");

const connectDB = async () => {
  const colors = {
    reset: "\x1b[0m",
    green: "\x1b[32m",
    red: "\x1b[31m",
    cyan: "\x1b[36m",
    bold: "\x1b[1m",
    dim: "\x1b[2m",
  };

  const line = `${colors.dim}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${colors.reset}`;

  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI is not defined in environment variables");
    }

    const connection = await mongoose.connect(process.env.MONGODB_URI);

    console.log("\n" + line);
    console.log(
      `${colors.bold}${colors.cyan}   DATABASE CONNECTION${colors.reset}`
    );
    console.log(line);

    console.log(
      `${colors.green}${colors.bold}   ✔ MongoDB Connected Successfully${colors.reset}`
    );

    console.log(
      `${colors.dim}   Host: ${connection.connection.host}${colors.reset}`
    );

    console.log(line + "\n");
  } catch (error) {
    console.error("\n" + line);
    console.error(
      `${colors.red}${colors.bold}   ✖ MongoDB Connection Failed${colors.reset}`
    );
    console.error(
      `${colors.red}   ${error.message}${colors.reset}`
    );
    console.error(line + "\n");

    process.exit(1);
  }
};

module.exports = connectDB;
