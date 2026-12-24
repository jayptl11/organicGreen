# Organic Green

Website gồm Trang chủ, Giới thiệu, danh mục, chi tiết sản phẩm, Liên hệ, Nhật ký trang trại và quản trị. Môi trường triển khai dùng Supabase. Môi trường nghiệm thu mặc định chặn lập chỉ mục.

## Nghiệm thu trên máy

1. Dùng Node.js 22.13 trở lên. Tại thư mục dự án, chạy `npm ci` rồi `npm run demo`. Nếu Turbopack không tạo được junction trên Windows, chạy `npm run demo -- --webpack`.
2. Mở `http://localhost:5174`. Trong **Bạn đang nuôi gì?**, chọn **Heo**, **Tập ăn**, mở **1101S** và gửi một yêu cầu với dữ liệu giả.
3. Mở `/quan-tri` và đăng nhập bằng tài khoản thử ghi ở cửa sổ lệnh. Vào **Yêu cầu tư vấn**, mở yêu cầu vừa gửi rồi đổi trạng thái.

Chế độ nghiệm thu dùng SQLite và ảnh lưu dưới `.local/`. Chế độ này chỉ bật bằng lệnh demo trong môi trường phát triển cục bộ. Dữ liệu thử được giữ khi khởi động lại. Có thể đổi cổng bằng `OG_DEMO_PORT`.

## Nghiệm thu Nhật ký trang trại

- Mở **Quản trị → Đối tác** bằng tài khoản thử. Điền một địa chỉ email giả kết thúc bằng `.test` và tên hiển thị. Mở **Mở lời mời thử** để đặt mật khẩu. Bản cục bộ hiển thị link trong quản trị và dùng dữ liệu giả, không gửi thư.
- Đối tác mở **Bạn muốn chia sẻ gì?** trong **Cộng đồng**. Có thể gửi chữ, tối đa 3 ảnh với tổng 3 MB hoặc một video MP4 tối đa 50 MB. **Bài viết của tôi** hiển thị trạng thái. Dùng một cửa sổ ẩn danh để kiểm tra video trước và sau khi bài được duyệt.
- Vào **Hồ sơ của tôi** để thay ảnh, tên hiển thị, tên trại và giới thiệu. Kiểm tra bằng tài khoản đối tác thứ hai. Tại **Quản trị → Đối tác**, tìm tên hoặc email, mở **Quản lý hồ sơ** và thử ẩn hồ sơ.
- Quản trị mở **Kiểm duyệt → Bài chờ duyệt**. Mở bài để duyệt hoặc trả lại kèm lý do. Sau khi duyệt có thể ghim một bài, ẩn, hiện lại hoặc xóa mềm. Tắt quyền đăng trong **Đối tác** sẽ chặn lần gửi tiếp theo của tài khoản đó. Bài đã công khai do quản trị quyết định ẩn riêng.
- Thử sửa một bài đã đăng. Bản cũ vẫn hiển thị đến khi duyệt bản sửa. Ảnh chỉ truy cập được qua đúng bài và trạng thái duyệt. Trình duyệt có thể thích một lần, bỏ thích, chia sẻ link và gửi bình luận chờ duyệt. Bình luận của cùng trình duyệt cách nhau tối thiểu 30 giây.

## Thao tác quản trị

- Mở **Quản trị → Sản phẩm → Thêm sản phẩm**. Điền mã, tên, danh mục và nội dung. Tải tối đa 6 ảnh PNG, JPEG hoặc WebP, mỗi ảnh tối đa 2 MB và tổng ảnh mới mỗi lần lưu tối đa 3 MB. Với nhãn bao, tải từng mặt vào một ô và chọn **Mặt trước bao** hoặc **Mặt sau bao** để xem trước. Chọn **Công khai** khi đã kiểm tra nội dung. Chọn **Ẩn** để gỡ khỏi danh mục công khai.
- Mở **Nhập Excel** và tải mẫu. Dùng trang tính **Sản phẩm** và giữ nguyên tên cột. Xóa hoặc thay dòng ví dụ trước khi nhập dữ liệu thật. Chọn file, bấm **Xem trước**, sửa các dòng được báo lỗi rồi mới **Xác nhận nhập**. Nhập mới ở trạng thái Nháp. Nhập lại đối chiếu theo mã và giữ ảnh, trạng thái cùng các trường tùy chọn đang có nếu ô tương ứng để trống. Nếu đổi vật nuôi, giai đoạn cũ được bỏ trừ khi file đã điền giai đoạn mới.
- Mở **Yêu cầu tư vấn** để lọc theo trạng thái. Bấm họ tên để xem sản phẩm quan tâm, lời nhắn và cập nhật cách xử lý.

## Kết nối Supabase và Vercel Preview

1. Dùng một dự án Supabase riêng cho nghiệm thu. Chạy các migration chưa áp dụng theo thứ tự trong `supabase/migrations/`, gồm migration bổ sung hồ sơ đối tác và video. Kiểm tra giới hạn tệp cấp dự án đủ cho MP4 50 MB. Chạy `supabase/seed.sql` trên dự án nghiệm thu nếu cần năm sản phẩm mẫu. Bài Nhật ký minh họa chỉ có ở bản cục bộ.
2. Tạo người quản trị trong **Authentication → Users**. Tắt đăng ký công khai trong thiết lập Auth. Đối tác nhận tài khoản qua thư mời từ quản trị. Dùng UUID người quản trị để cấp quyền trong SQL Editor.

   ```sql
   insert into public.admins (user_id) values ('UUID-TAI-KHOAN-QUAN-TRI');
   ```

3. Sao chép `.env.example` thành `.env.local` cho môi trường phát triển. Điền URL, publishable key và secret key máy chủ của Supabase. Để gửi thông báo tư vấn qua Resend, đặt `RESEND_API_KEY` và `OG_LEAD_NOTIFY_FROM` với địa chỉ gửi trên domain đã xác minh trong Resend. Nếu dùng SMTP, cấu hình `OG_SMTP_HOST`, `OG_SMTP_PORT`, `OG_SMTP_USER`, `OG_SMTP_PASS` và địa chỉ gửi được SMTP cho phép. Sau khi áp dụng migration `20261224120000_lead_email_settings.sql`, quản trị viên đặt địa chỉ nhận trong **Yêu cầu tư vấn → Email nhận thông báo**. Biến `OG_LEAD_NOTIFY_EMAIL` chỉ dùng khi quản trị viên chưa lưu cấu hình lần nào. Dùng hộp thư kiểm thử được chỉ định ở Preview.
4. Trên Vercel của dự án, chọn thư mục ứng dụng Next.js và thêm các biến tương ứng cho **Preview**. Đặt `OG_SITE_URL` về URL xem thử ổn định khi đã biết, giữ `OG_ALLOW_INDEXING=0` và bật bảo vệ truy cập cho bản nghiệm thu. Kiểm tra hai luồng quản trị và tư vấn trên Preview trước khi gửi khách.
5. Trong Supabase Auth, cấu hình SMTP bằng thông tin của nhà cung cấp thư cho dự án. Đặt Site URL trùng với `OG_SITE_URL`, chỉ gồm địa chỉ gốc HTTPS và không có dấu gạch chéo ở cuối. Thêm hai URL tuyệt đối `https://<dia-chi-duoc-duyet>/cong-dong/dat-mat-khau` và `https://<dia-chi-duoc-duyet>/quan-tri/dat-mat-khau` vào danh sách redirect. Dán nội dung `supabase/templates/community-invite.html` vào mẫu Invite và `supabase/templates/community-recovery.html` vào mẫu Reset Password. Thử nhận cả thư mời đầu, thư gửi lại và đặt lại mật khẩu quản trị với địa chỉ do đội nghiệm thu kiểm soát trước khi bàn giao.

## Gửi mã OTP qua Resend

1. Trong Resend, xác minh tên miền gửi mail và tạo API key có quyền gửi cho tên miền đó.
2. Mở **Supabase → Authentication → Emails → SMTP Settings**. Bật custom SMTP, đặt host `smtp.resend.com`, port `465`, username `resend`. Nhập API key Resend vào ô Password. Dùng tên người gửi **Organic Green** và địa chỉ gửi thuộc tên miền đã xác minh. [Thông số SMTP Resend](https://resend.com/changelog/smtp-service)
3. Giữ **Confirm email** bật trong Supabase Auth. Trong **Sign In / Providers → Email**, đặt **Email OTP length** thành `6` và **Email OTP expiration** thành `300` giây. Thời hạn này áp dụng cho cả mã và liên kết xác thực gửi qua email. Mở **Emails → Confirm sign up**, đặt tiêu đề **Mã xác thực Organic Green** và dán nội dung [mẫu email đăng ký](supabase/templates/community-signup.html).
4. Trên Vercel, đặt `OG_COMMUNITY_OTP_ENABLED=1` cho môi trường đã cấu hình gửi mail rồi triển khai lại. Thử đăng ký bằng một địa chỉ email bạn kiểm soát, nhập mã nhận được và kiểm tra quyền bình luận. [Biến môi trường Vercel](https://vercel.com/docs/environment-variables)

Sau khi sửa thiết kế chung hoặc thông tin liên hệ mặc định, chạy `node scripts/render-auth-emails.mjs` để cập nhật ba tệp HTML. Lưu các mẫu mới trong **Supabase → Authentication → Emails → Templates** của từng môi trường. Mẫu thư xác thực được lưu ở Supabase, nên triển khai ứng dụng trên Vercel chỉ cập nhật mẫu thông báo tư vấn.

## Kiểm tra trước khi bàn giao

- Chạy `npm run typecheck` và `npm run build`. Trên Windows có thể dùng `npm run build -- --webpack` nếu sandbox hạn chế junction.
- Kiểm tra đăng nhập, tạo sản phẩm, đổi trạng thái công khai/ẩn, nhập Excel hợp lệ và Excel có dòng lỗi. Dùng cửa sổ ẩn danh để kiểm tra danh mục chỉ có sản phẩm công khai và trang quản trị yêu cầu đăng nhập.
- Trên Preview kiểm tra thư mời thật, liên kết hết hạn, quyền đối tác, ảnh chờ duyệt, bản sửa, trạng thái bài ẩn và bình luận. Sau khi khách duyệt, chuẩn bị bài thật được phép đăng, người duyệt nội dung, Supabase và biến môi trường Production. Chuyển tên miền sau khi đối chiếu URL cũ có dữ liệu, sau đó kiểm tra HTTPS, thư mời, lưu tư vấn và duyệt bài trên tên miền chính.
- Bản nghiệm thu dùng ảnh hiện trường có nhãn minh họa. Khi nhận ảnh thật và danh mục, thay ảnh được xác nhận, nhập danh mục vào môi trường nghiệm thu trước rồi rà lại tên, mã, nhóm và giai đoạn. Lập bảng URL cũ → URL mới sau khi nhận bản xuất nguồn. Tên miền chính và việc bật lập chỉ mục thực hiện ở đợt ra mắt.

## Cấu hình AI

1. Áp dụng migration AI trên đúng dự án Supabase. Tạo `OG_AI_ENCRYPTION_KEY` riêng cho mỗi môi trường bằng `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`. Lưu giá trị vào `.env.local` hoặc biến môi trường máy chủ trên Vercel và giữ ổn định để đọc lại API key đã mã hóa.
2. Trong **Quản trị → Cấu hình AI**, nhập nhà cung cấp, mã model và API key, chọn khả năng đọc ảnh hoặc video cần thử. Với API tương thích OpenAI, nhập URL gốc công khai trước phần `/chat/completions`. Dùng Gemini hỗ trợ video để kiểm tra MP4. Lần thử video dùng clip công khai trên Trang chủ.
3. Bật **Chatbox** và chọn **Chỉ ghi đề xuất** để nghiệm thu trước. Xem nhãn và lý do trong **Kiểm duyệt**. Chỉ chọn **Tự công khai nội dung sạch** sau khi duyệt kết quả thử. Khi AI lỗi hoặc model thiếu khả năng đọc tệp, nội dung ở trạng thái **Chờ duyệt** để quản trị viên xử lý.

### Bài viết AI tự động

1. Trong **Quản trị → Cấu hình AI → Kết nối AI**, thêm kết nối Cloudflare bằng Account ID và API Token có quyền Workers AI trên tài khoản đó. Chọn `@cf/black-forest-labs/flux-2-klein-4b` và thử tạo ảnh. Cấu hình chữ có thể dùng kết nối DeepSeek đã lưu trong chat.
2. Trên từng môi trường, đặt `OG_AI_POSTS_CRON_SECRET` trên Vercel bằng giá trị ngẫu nhiên từ 32 ký tự. Trong Supabase Vault của cùng môi trường, lưu giá trị đó với tên `og_ai_posts_cron_secret` và địa chỉ HTTPS đầy đủ của `/api/cron/ai-community` với tên `og_ai_posts_cron_url`. Điểm gọi API cần truy cập được từ Supabase và tự kiểm tra khóa. Dùng URL nghiệm thu cho cron nghiệm thu.
3. Chạy migration `20261220150000_ai_post_schedules.sql` và `20261221100000_ai_post_schedule_dates.sql` trước khi triển khai lịch theo ngày. Lịch và các lượt chạy cũ được giữ, mặc định chạy mỗi ngày.
4. Trong **Quản trị → Bài AI Cộng đồng**, đặt tối đa 8 lịch theo giờ Việt Nam. Mỗi lịch có đề tài, chuyên mục và chế độ riêng, với lựa chọn chạy mỗi ngày, theo thứ hoặc vào một ngày cụ thể. Bấm **Tạo thử** và chọn lịch để xem nội dung và ảnh trước khi bật **Chờ duyệt** hoặc **Tự đăng**.
