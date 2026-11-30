const dns = require("dns");
dns.setServers(["8.8.8.8", "1.1.1.1"]);

require("dotenv").config();
const app = require("./app");
const connectDB = require("./config/db");
const logger = require("./config/logger");

const REQUIRED_ENV_VARS = ["MONGO_URI", "JWT_SECRET"];
for (const key of REQUIRED_ENV_VARS) {
  if (!process.env[key]) {
    logger.error(`Missing required environment variable: ${key}`);
    process.exit(1);
  }
}

if (!process.env.ALLOWED_ORIGINS) {
  logger.warn(
    "ALLOWED_ORIGINS is not set; using localhost defaults. Set ALLOWED_ORIGINS in production."
  );
}

connectDB();

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  logger.info(`Server running on port ${PORT}`);
});
