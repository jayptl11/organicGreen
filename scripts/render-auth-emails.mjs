import { writeFile } from "node:fs/promises";
import { companyName, legacyContacts } from "../lib/contact-defaults.ts";
import { emailButton, renderOrganicEmail } from "../lib/email-layout.ts";

const inviteUrl = "{{ .RedirectTo }}#token_hash={{ .TokenHash }}&type=invite";
const recoveryUrl = "{{ .RedirectTo }}#token_hash={{ .TokenHash }}&type=recovery";

const templates = {
  "community-signup": {
    title: "Xác thực email đăng ký",
    preview: "Mã xác thực để hoàn tất đăng ký Cộng đồng Organic Green.",
    bodyHtml: `<p style="margin:0;">Nhập mã 6 chữ số dưới đây vào trang đăng ký để xác thực email và tạo tài khoản Cộng đồng Organic Green.</p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:20px 0;">
            <tr><td align="center" bgcolor="#ecf4e7" style="padding:16px 12px;border:1px solid #d6e5cd;border-radius:10px;">
              <div style="color:#45634c;font-size:13px;font-weight:bold;">Mã xác thực</div>
              <div style="color:#193729;font:bold 32px/1.4 Consolas,'Courier New',monospace;letter-spacing:.14em;">{{ .Token }}</div>
            </td></tr>
          </table>
          <p style="margin:0 0 12px;"><strong>Mã hết hạn sau 5 phút kể từ lúc gửi.</strong> Nếu mã hết hạn, chọn <strong>Gửi lại mã</strong> trên màn nhập mã.</p>
          <p style="margin:0;color:#536258;font-size:14px;">Giữ mã này cho riêng bạn. Nếu bạn không đăng ký, hãy bỏ qua email này.</p>`,
  },
  "community-invite": {
    title: "Lời mời trở thành đối tác",
    preview: "Kích hoạt tài khoản đối tác Cộng đồng Organic Green.",
    bodyHtml: `<p style="margin:0;">Organic Green mời bạn tham gia Cộng đồng với vai trò đối tác. Sau khi kích hoạt, bạn có thể cập nhật hồ sơ và gửi bài chia sẻ về trang trại.</p>
          ${emailButton("Kích hoạt tài khoản đối tác", inviteUrl)}
          <p style="margin:0;color:#536258;font-size:14px;">Nút trên mở trang đặt mật khẩu. Nếu liên kết đã hết hạn, hãy liên hệ Organic Green để được gửi lại. Nếu bạn không chờ lời mời này, hãy bỏ qua email.</p>`,
  },
  "community-recovery": {
    title: "Đặt lại mật khẩu",
    preview: "Yêu cầu đặt lại mật khẩu tài khoản Organic Green.",
    bodyHtml: `{{ if eq .RedirectTo (printf "%s/cong-dong/dat-mat-khau" .SiteURL) }}
          <p style="margin:0;">Bạn vừa yêu cầu đặt lại mật khẩu cho tài khoản Cộng đồng Organic Green. Mở liên kết dưới đây để tạo mật khẩu.</p>
          ${emailButton("Đặt lại mật khẩu Cộng đồng", recoveryUrl)}
          {{ else if eq .RedirectTo (printf "%s/quan-tri/dat-mat-khau" .SiteURL) }}
          <p style="margin:0;">Bạn vừa yêu cầu đặt lại mật khẩu cho tài khoản quản trị Organic Green. Mở liên kết dưới đây để tạo mật khẩu mới.</p>
          ${emailButton("Đặt lại mật khẩu quản trị", recoveryUrl)}
          {{ else }}
          <p style="margin:0;">Mở liên kết dưới đây để tạo mật khẩu mới cho tài khoản Organic Green.</p>
          ${emailButton("Đặt lại mật khẩu", "{{ .ConfirmationURL }}")}
          {{ end }}
          <p style="margin:0;color:#536258;font-size:14px;">Nếu liên kết hết hạn, hãy yêu cầu một email mới từ trang đăng nhập. Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này.</p>`,
  },
};

await Promise.all(Object.entries(templates).map(([name, template]) =>
  writeFile(new URL(`../supabase/templates/${name}.html`, import.meta.url), renderOrganicEmail({
    ...template, siteUrl: "{{ .SiteURL }}", company: companyName, contacts: legacyContacts,
  }), "utf8"),
));
