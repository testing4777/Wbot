import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason
} from "@whiskeysockets/baileys";

import fs from "fs";
import P from "pino";

let sock;

async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState("./session");

  sock = makeWASocket({
    logger: P({ level: "silent" }),
    auth: state,
    printQRInTerminal: false // ❌ QR disabled
  });

  sock.ev.on("creds.update", saveCreds);

  // 🔐 Pairing code ONLY first time
  if (!state.creds.registered) {
    setTimeout(async () => {
      try {
        const phoneNumber = "916387683552"; // apna number yaha
        const code = await sock.requestPairingCode(phoneNumber);
        console.log("🔐 PAIRING CODE:", code);
      } catch (e) {
        console.log("❌ Pairing error:", e.message);
      }
    }, 3000);
  }

  // 📩 MESSAGE HANDLER (self + others)
  sock.ev.on("messages.upsert", async ({ messages }) => {
    try {
      const msg = messages[0];
      if (!msg.message) return;

      const jid = msg.key.remoteJid;

      const text =
        msg.message.conversation ||
        msg.message.extendedTextMessage?.text;

      if (!text) return;

      // 🔁 Bot apne hi reply pe reply na kare
      if (msg.key.fromMe && text.startsWith("🤖")) return;

      const replies = JSON.parse(
        fs.readFileSync("./reply.json", "utf-8")
      );

      const userMsg = text.toLowerCase().trim();
      const reply = replies[userMsg];

      // ❗ JSON me reply nahi mila → bot chup rahega
      if (!reply) return;

      await sock.sendMessage(jid, { text: reply });

    } catch (err) {
      console.log("Reply error:", err.message);
    }
  });

  // 🔁 AUTO RECONNECT LOGIC
  sock.ev.on("connection.update", ({ connection, lastDisconnect }) => {
    if (connection === "open") {
      console.log("✅ WhatsApp Bot Connected");
    }

    if (connection === "close") {
      const reason =
        lastDisconnect?.error?.output?.statusCode;

      console.log("❌ Disconnected. Reason:", reason);

      if (reason === DisconnectReason.loggedOut) {
        console.log(
          "⚠️ Logged out! session folder delete karke dobara pairing karo"
        );
      } else {
        console.log("🔄 Reconnecting...");
        setTimeout(startBot, 3000);
      }
    }
  });
}

startBot();
