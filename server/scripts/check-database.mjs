// Tests your Supabase database password from your own computer, then copies the exact
// DATABASE_URL to the clipboard. The password is never printed, saved or sent anywhere
// except to your Supabase database.
import { spawnSync } from "node:child_process";
import readline from "node:readline";
import pg from "pg";

const USER = "postgres.zkhozxaslgogcwjmszeu";
const HOST = process.env.CHECK_DB_HOST || "aws-1-ap-southeast-1.pooler.supabase.com";
const PORT = Number(process.env.CHECK_DB_PORT || 5432);

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    let muted = false;
    rl._writeToOutput = (text) => {
      if (!muted) process.stdout.write(text);
      else if (text.length === 1 && text >= " ") process.stdout.write("*");
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
    muted = true;
  });
}

console.log("\n Yumlly database check");
console.log(" Paste or type the database password (right-click pastes). It stays hidden.\n");
const password = (await askHidden(" Password: ")).trim();

if (!password) {
  console.log("\n Nothing entered. Run this again and paste the password.");
  process.exit(1);
}
if (/^\[.*\]$|YOUR[_-]?(DATABASE[_-]?)?PASSWORD|NEW_PASSWORD/i.test(password)) {
  console.log("\n That is the placeholder text, not your password. Use the password you set in Supabase.");
  process.exit(1);
}

console.log(`\n Connecting (${password.length} characters)...`);
const client = new pg.Client({
  host: HOST,
  port: PORT,
  user: USER,
  password,
  database: "postgres",
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 15000
});

try {
  await client.connect();
  await client.query("select 1");
  await client.end();
} catch (error) {
  if (error.code === "28P01") {
    console.log("\n Supabase says this password is WRONG.");
    console.log(" Reset it: Supabase > Project Settings > Database > Reset database password.");
    console.log(" Use only letters and numbers, press the confirm button, wait a minute, then run this again.");
  } else {
    console.log(`\n Could not connect: ${error.message}`);
    console.log(" If it mentions too many attempts, wait 5 minutes and try again.");
  }
  process.exit(1);
}

const url = `postgresql://${USER}:${encodeURIComponent(password)}@${HOST}:${PORT}/postgres`;
const copied = spawnSync("clip", { input: url }).status === 0;
console.log("\n SUCCESS: the password works.");
if (copied) {
  console.log(" The complete DATABASE_URL is now on your clipboard.");
  console.log(" In Render: Environment > edit DATABASE_URL > select all > paste (Ctrl+V) >");
  console.log(" Save, rebuild, and deploy.");
  console.log(" Afterwards copy any other text, so the password doesn't stay on the clipboard.");
} else {
  console.log(" Couldn't use the clipboard. Use this password in DATABASE_URL in Render.");
}
