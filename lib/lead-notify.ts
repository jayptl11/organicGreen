import net from "node:net";
import tls from "node:tls";
import { dateInVietnam, type LeadInput } from "./catalog";
import { contactDetails, localDemo, publicSiteOrigin } from "./config";
import { companyName } from "./contact-defaults";
import { emailButton, escapeEmailHtml, renderOrganicEmail } from "./email-layout";
import { isLeadEmail, readLeadEmailRecipients } from "./lead-email-settings";

type MailPayload = { to: string[]; from: string; subject: string; text: string; html: string };

function encodeHeader(value: string) {
  return `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

function encodeMimeBody(value: string) {
  return Buffer.from(value, "utf8").toString("base64").match(/.{1,76}/g)?.join("\r\n") ?? "";
}

function buildLeadEmail(lead: LeadInput, createdAt: string): Omit<MailPayload, "to" | "from"> {
  const origin = publicSiteOrigin();
  const adminUrl = origin ? `${origin}/quan-tri/yeu-cau` : "/quan-tri/yeu-cau";
  const product = lead.product_label || "Chưa chọn sản phẩm cụ thể";
  const message = lead.message || "(Không có lời nhắn)";
  const sentAt = dateInVietnam(createdAt);
  const contacts = contactDetails();
  const subject = `[Organic Green] Yêu cầu tư vấn mới từ ${lead.name} (${lead.phone})`;
  const text = [
    "Website Organic Green vừa nhận được yêu cầu tư vấn mới:",
    "",
    `Họ tên: ${lead.name}`,
    `Số điện thoại: ${lead.phone}`,
    `Sản phẩm quan tâm: ${product}`,
    `Lời nhắn: ${message}`,
    `Thời gian gửi: ${sentAt}`,
    "",
    `Xem và cập nhật xử lý tại: ${adminUrl}`,
    "",
    companyName,
    contacts.address,
    `Hotline ${[contacts.phone, contacts.backupPhone].filter(Boolean).join(" · ")}`,
    contacts.email,
    `Zalo: ${contacts.zalo}`,
    `Facebook Messenger: ${contacts.messenger}`,
  ].join("\n");
  const rows = [
    ["Họ tên", escapeEmailHtml(lead.name)],
    ["Số điện thoại", `<a href="tel:${escapeEmailHtml(lead.phone)}" style="color:#28553b;">${escapeEmailHtml(lead.phone)}</a>`],
    ["Sản phẩm", escapeEmailHtml(product)],
    ["Lời nhắn", escapeEmailHtml(message).replaceAll("\n", "<br>")],
    ["Thời gian", escapeEmailHtml(sentAt)],
  ].map(([label, value]) => `<tr><th scope="row" align="left" valign="top" width="32%" style="padding:8px 6px;border-bottom:1px solid #e2eadb;color:#405448;">${label}</th>
          <td valign="top" style="padding:8px 6px;border-bottom:1px solid #e2eadb;overflow-wrap:anywhere;">${value}</td></tr>`).join("\n");
  const html = renderOrganicEmail({
    title: "Yêu cầu tư vấn mới",
    preview: "Website Organic Green vừa nhận được một yêu cầu tư vấn.",
    bodyHtml: `<p style="margin:0 0 12px;">Thông tin khách gửi từ website Organic Green.</p>
          <table width="100%" cellspacing="0" cellpadding="0" border="0" style="table-layout:fixed;font-size:14px;">
          ${rows}
          </table>
          ${origin ? emailButton("Mở trang Yêu cầu tư vấn", adminUrl) : ""}`,
    siteUrl: origin, company: companyName, contacts,
  });
  return { subject, text, html };
}

async function sendViaResend(apiKey: string, payload: MailPayload) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: payload.from, to: payload.to, subject: payload.subject, text: payload.text, html: payload.html }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`RESEND_HTTP_${response.status}`);
  }
}

function sendViaSmtp(config: { host: string; port: number; user: string; pass: string }, payload: MailPayload): Promise<void> {
  return new Promise((resolve, reject) => {
    const secure = config.port === 465;
    let socket: net.Socket | tls.TLSSocket = secure
      ? tls.connect({ host: config.host, port: config.port, servername: config.host })
      : net.connect({ host: config.host, port: config.port });
    let buffer = "";
    let settled = false;
    let waiter: ((line: string) => void) | null = null;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      if (error) reject(error); else resolve();
    };
    const timer = setTimeout(() => finish(new Error("SMTP_TIMEOUT")), 10_000);

    const attachData = (sock: net.Socket | tls.TLSSocket) => {
      sock.setEncoding("utf8");
      sock.on("error", (err) => finish(err));
      sock.on("data", (chunk: string) => {
        buffer += chunk;
        while (buffer.includes("\r\n")) {
          const index = buffer.indexOf("\r\n");
          const line = buffer.slice(0, index);
          buffer = buffer.slice(index + 2);
          if (/^\d{3} /.test(line) && waiter) {
            const cb = waiter;
            waiter = null;
            cb(line);
          }
        }
      });
    };

    const readReply = () => new Promise<string>((res, rej) => {
      if (settled) { rej(new Error("SMTP_CLOSED")); return; }
      waiter = res;
    });
    const expect = async (cmd: string | null, codes: string[]) => {
      if (cmd !== null) socket.write(`${cmd}\r\n`);
      const line = await readReply();
      if (!codes.some((code) => line.startsWith(code))) throw new Error(`SMTP_ERROR_${line.slice(0, 3)}`);
      return line;
    };

    attachData(socket);
    const fromEmail = payload.from.match(/<([^>]+)>/)?.[1] ?? payload.from;
    const boundary = `og_${Date.now().toString(36)}`;
    const body = [
      `From: ${payload.from}`,
      `To: ${payload.to.join(", ")}`,
      `Subject: ${encodeHeader(payload.subject)}`,
      "MIME-Version: 1.0",
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      encodeMimeBody(payload.text),
      `--${boundary}`,
      "Content-Type: text/html; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      encodeMimeBody(payload.html),
      `--${boundary}--`,
      ".",
    ].join("\r\n");

    socket.once(secure ? "secureConnect" : "connect", () => {
      void (async () => {
        await expect(null, ["220"]);
        await expect("EHLO organic-green.local", ["250"]);
        if (!secure) {
          await expect("STARTTLS", ["220"]);
          const upgraded = tls.connect({ socket, servername: config.host });
          socket = upgraded;
          attachData(upgraded);
          await new Promise<void>((res) => upgraded.once("secureConnect", res));
          await expect("EHLO organic-green.local", ["250"]);
        }
        const auth = Buffer.from(`\0${config.user}\0${config.pass}`, "utf8").toString("base64");
        await expect(`AUTH PLAIN ${auth}`, ["235"]);
        await expect(`MAIL FROM:<${fromEmail}>`, ["250"]);
        for (const recipient of payload.to) await expect(`RCPT TO:<${recipient}>`, ["250", "251"]);
        await expect("DATA", ["354"]);
        await expect(body, ["250"]);
        await expect("QUIT", ["221"]).catch(() => {});
        finish();
      })().catch((err) => finish(err instanceof Error ? err : new Error(String(err))));
    });
  });
}

function leadEmailTransport() {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const smtpHost = process.env.OG_SMTP_HOST?.trim();
  const smtpUser = process.env.OG_SMTP_USER?.trim();
  const smtpPass = process.env.OG_SMTP_PASS?.trim();
  const smtpPort = Number(process.env.OG_SMTP_PORT || "465");
  const sender = process.env.OG_LEAD_NOTIFY_FROM?.trim();
  const from = sender || (!resendKey && smtpUser && isLeadEmail(smtpUser) ? `Organic Green <${smtpUser}>` : "");
  const smtp = smtpHost && smtpUser && smtpPass && Number.isInteger(smtpPort) && smtpPort > 0
    ? { host: smtpHost, port: smtpPort, user: smtpUser, pass: smtpPass } : null;
  return { from: /[\r\n]/.test(from) ? "" : from, resendKey, smtp };
}

export function leadEmailTransportConfigured() {
  const { from, resendKey, smtp } = leadEmailTransport();
  return Boolean(from && (resendKey || smtp));
}

export async function notifyLeadByEmail(lead: LeadInput, createdAt = new Date().toISOString()) {
  if (localDemo()) return;
  try {
    const to = await readLeadEmailRecipients();
    if (!to.length) return;
    const { from, resendKey, smtp } = leadEmailTransport();
    if (!from) {
      console.warn("organic_green_lead_email_missing_sender");
      return;
    }
    if (!resendKey && !smtp) {
      console.warn("organic_green_lead_email_missing_transport");
      return;
    }
    const content = buildLeadEmail(lead, createdAt);
    if (resendKey) {
      await sendViaResend(resendKey, { ...content, to, from });
    } else if (smtp) {
      await sendViaSmtp(smtp, { ...content, to, from });
    }
  } catch (error) {
    console.error("organic_green_lead_email_failed", {
      message: error instanceof Error ? error.message : "UNKNOWN",
    });
  }
}
