import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import { Pool } from "pg";

dotenv.config();

const run = async () => {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL environment variable is missing.");
  }

  const sqlPath = path.resolve(process.cwd(), "prisma/sql/listing_search_engine.sql");
  const sql = fs.readFileSync(sqlPath, "utf8");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  try {
    await pool.query(sql);
    console.log("Applied listing search SQL successfully.");
  } finally {
    await pool.end();
  }
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
