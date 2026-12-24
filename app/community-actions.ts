"use server";

import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag, updateTag } from "next/cache";
import { after } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { scheduleAIReview } from "@/lib/ai-moderation";
import { blockedCommunityComment } from "@/lib/community-comment-filter";
import {
  acceptPartnerInvite, changePartnerPassword, communityEmailStatus, communityMemberSession, communityRegistrationAvailable, invitePartner, partnerSession, requestPartnerPasswordReset,
  requireCommunityProfile, requirePartner, sendCommunityRegistrationCode, sendPartnerPasswordResetByAdmin, setPartnerAccess, signInPartner, signOutPartner, verifyCommunityRegistrationCode,
} from "@/lib/community-auth";
import {
  addCommunityComment, commentPublications, communityFilename, communityPostForAdmin, moderateCommunityComment, moderatePost, ownPendingComments, partnerDeletePost,
  partnerPost, publishedCommentReplies, publishedComments, saveAdminCommunityPost, savePost, setCommunityLike, withOwnComments, writeOwnComment,
} from "@/lib/community-data";
import {
  commentReplyPageSize, communityTitleLimit, communityVideoFilename, feedCommentPageSize, partnerProfilePath, postPath,
  safePartnerNext, topics, type CommentDecision, type CommentPublication, type PostDecision, type Topic,
} from "@/lib/community";
import { savePartnerProfile } from "@/lib/community-profile";
import { isRegistrationEmail, registrationPhone, type CommunityRegistrationDetails } from "@/lib/community-registration";
import { checkCommunityVideo } from "@/lib/community-video";
import { uuid } from "@/lib/data";
import { dupeKey } from "@/lib/catalog";
import { field, imageFile } from "@/lib/validation";
import { applyAsPartner, reviewPartnerApplication } from "@/lib/partner-applications";
import { publicCommunityFeedTag, publicCommunityJournalTag } from "@/lib/public-community-cache";
import { acceptPublicForm } from "@/lib/public-form-limit";

export type CommunityState = { error?: string; message?: string; inviteLink?: string };
export type CommentSubmission = CommunityState & { commentId?: string };
export type CommunityRegistrationState = CommunityState & { verificationEmail?: string };
export type CommunityRecoveryState = CommunityState & { linkInvalid?: boolean };
const emailAddress = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const moderation = new Set(["approve", "return", "pin", "unpin", "hide", "restore", "delete"]);

function reason(error: unknown) {
  return (error as { message?: unknown })?.message || "";
}

function authRateLimited(error: unknown) {
  const { status, code } = (error ?? {}) as { status?: number; code?: string };
  return status === 429 || code === "over_request_rate_limit" || code === "over_email_send_rate_limit";
}

function refreshCommunity() {
  updateTag(publicCommunityFeedTag);
  updateTag(publicCommunityJournalTag);
  revalidatePath("/");
  revalidatePath("/cong-dong");
  revalidatePath("/cong-dong/bai-viet/[slug]", "page");
  revalidatePath("/cong-dong/bai-cua-toi");
  revalidatePath("/cong-dong/doi-tac/[id]", "page");
  revalidatePath("/quan-tri");
  revalidatePath("/quan-tri/kiem-duyet");
  revalidatePath("/quan-tri/kiem-duyet/[id]", "page");
}

export async function partnerLoginAction(_state: CommunityState, form: FormData): Promise<CommunityState> {
  const email = field(form, "email").toLowerCase();
  const password = form.get("password");
  const next = safePartnerNext(field(form, "next"));
  if (!emailAddress.test(email) || email.length > 254 || typeof password !== "string" || !password || password.length > 256) {
    return { error: "Nhập email và mật khẩu." };
  }
  let account: Awaited<ReturnType<typeof signInPartner>>;
  try {
    account = await signInPartner(email, password);
    if (!account) return { error: "Email, mật khẩu hoặc trạng thái tài khoản chưa hợp lệ." };
  } catch (error) {
    if (authRateLimited(error)) return { error: "Bạn đã thử đăng nhập nhiều lần. Vui lòng thử lại sau ít phút." };
    return { error: "Chưa kết nối được dịch vụ đăng nhập. Vui lòng thử lại." };
  }
  const destination = new URL(next || "/cong-dong", "https://organicgreen.invalid");
  destination.searchParams.set("phien", "dang-nhap");
  redirect(destination.pathname + destination.search + destination.hash);
}

export async function registerCommunityAction(_state: CommunityRegistrationState, form: FormData): Promise<CommunityRegistrationState> {
  const intent = field(form, "intent") || (form.has("otp") ? "verify" : "send");
  const email = field(form, "email").toLowerCase();
  const followUp = intent === "verify" || intent === "resend";
  if (!communityRegistrationAvailable()) return { error: "Đăng ký Cộng đồng hiện chưa khả dụng." };
  if (!isRegistrationEmail(email) || field(form, "company_site")) {
    return { error: "Nhập email đúng định dạng, ví dụ ten@example.com." };
  }
  const verificationEmail = followUp ? email : undefined;
  const emailUnavailable = "Email này không thể dùng để đăng ký mới. Hãy đăng nhập nếu đã có tài khoản hoặc dùng email khác.";
  let details: CommunityRegistrationDetails | undefined;
  if (intent === "send" || intent === "verify") {
    const name = field(form, "name").replace(/\s+/gu, " ");
    const fullName = field(form, "full_name").replace(/\s+/gu, " ");
    const phone = registrationPhone(field(form, "phone"));
    if (!fullName || fullName.length > 100 || !/\p{L}/u.test(fullName) || /\p{Cc}/u.test(fullName)) {
      return { error: "Nhập họ và tên hợp lệ, tối đa 100 ký tự." };
    }
    if (!name || name.length > 60) return { error: "Nhập tên hiển thị từ 1 đến 60 ký tự." };
    if (!phone) return { error: "Nhập số điện thoại Việt Nam hợp lệ, bắt đầu bằng 0 hoặc +84." };
    details = { name, fullName, phone };
  } else if (intent !== "resend") {
    return { error: "Yêu cầu đăng ký chưa hợp lệ." };
  }

  if (intent === "verify" && details) {
    const token = field(form, "otp");
    const password = form.get("password");
    if (!/^\d{6}$/.test(token)) return { verificationEmail, error: "Nhập đúng 6 chữ số trong email." };
    if (typeof password !== "string" || password.length < 10 || Buffer.byteLength(password) > 72) {
      return { verificationEmail, error: "Chọn mật khẩu từ 10 ký tự và không quá dài." };
    }
    if (password !== form.get("confirm_password")) return { verificationEmail, error: "Mật khẩu xác nhận chưa khớp." };
    try {
      if (await communityEmailStatus(email) !== "pending") return { error: emailUnavailable };
      if (!await verifyCommunityRegistrationCode(email, token, password, details)) return { verificationEmail, error: "Mã không đúng hoặc đã hết hạn. Bạn có thể gửi lại mã." };
    } catch (error) {
      if (reason(error) === "COMMUNITY_SIGNUP_PASSWORD_FAILED") {
        return { error: "Email đã xác thực nhưng chưa lưu được mật khẩu. Chọn Quên mật khẩu để đặt lại." };
      }
      if (authRateLimited(error)) return { verificationEmail, error: "Bạn đã thử xác thực nhiều lần. Vui lòng thử lại sau ít phút." };
      return { verificationEmail, error: "Chưa xác thực được tài khoản. Vui lòng thử lại." };
    }
    redirect(safePartnerNext(field(form, "next")) || "/cong-dong");
  }

  let canVerify = intent === "resend";
  try {
    if (await communityMemberSession()) return { error: "Bạn đã đăng nhập Cộng đồng." };
    if (!await acceptPublicForm("partner-application")) {
      return { verificationEmail, error: "Bạn đã yêu cầu nhiều mã. Vui lòng thử lại sau ít phút." };
    }
    const status = await communityEmailStatus(email);
    canVerify = status === "pending";
    if (!canVerify && !(status === "new" && intent === "send")) return { error: emailUnavailable };
    const sent = await sendCommunityRegistrationCode(email, canVerify ? undefined : details?.name);
    if (!sent) return { error: emailUnavailable };
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === "user_already_exists" || code === "email_exists") return { error: emailUnavailable };
    if (code === "email_address_invalid") return { error: "Địa chỉ email này không nhận được mã. Hãy kiểm tra lại hoặc dùng email khác." };
    return { verificationEmail: canVerify ? email : undefined, error: authRateLimited(error) ? "Bạn vừa yêu cầu mã. Vui lòng chờ trước khi yêu cầu lại."
      : "Chưa gửi được mã xác thực. Vui lòng thử lại sau." };
  }
  return { verificationEmail: email, message: "Kiểm tra email để lấy mã xác thực vừa gửi." };
}

export async function requestPartnerResetAction(_state: CommunityState, form: FormData): Promise<CommunityState> {
  const email = field(form, "email").toLowerCase();
  if (!emailAddress.test(email) || email.length > 254) {
    return { error: "Nhập địa chỉ email hợp lệ." };
  }
  try {
    if (!await acceptPublicForm("partner-reset")) {
      return { error: "Bạn đã yêu cầu nhiều lần. Vui lòng thử lại sau ít phút." };
    }
    const result = await requestPartnerPasswordReset(email);
    if (result.demo) {
      return {
        message: "Nếu email này là tài khoản đối tác đang hoạt động, liên kết đặt lại mật khẩu đã được tạo.",
        inviteLink: result.resetLink,
      };
    }
    return { message: "Nếu email này thuộc tài khoản Cộng đồng, chúng tôi sẽ gửi hướng dẫn đặt lại mật khẩu." };
  } catch (error) {
    if (authRateLimited(error)) return { error: "Vui lòng chờ ít phút trước khi yêu cầu liên kết mới." };
    if (reason(error) === "INVITE_ORIGIN") {
      return { error: "Tính năng gửi email đặt lại mật khẩu chưa được bật. Vui lòng liên hệ Organic Green để được hỗ trợ." };
    }
    return { error: "Chưa gửi được email đặt lại mật khẩu. Vui lòng thử lại sau." };
  }
}

export async function adminSendPartnerResetAction(_state: CommunityState, form: FormData): Promise<CommunityState> {
  await requireAdmin();
  const id = field(form, "id");
  if (!uuid.test(id)) return { error: "Tài khoản đối tác không hợp lệ." };
  try {
    const inviteLink = await sendPartnerPasswordResetByAdmin(id);
    return {
      message: inviteLink ? "Đã tạo liên kết đặt lại mật khẩu thử." : "Đã gửi email đặt lại mật khẩu cho đối tác.",
      inviteLink,
    };
  } catch (error) {
    if (reason(error) === "INVITE_ORIGIN") return { error: "Website chưa gửi được email đặt lại mật khẩu. Báo người phụ trách website để kiểm tra cấu hình tên miền." };
    if (reason(error) === "PARTNER_CHANGED") return { error: "Chỉ gửi đặt lại mật khẩu được cho đối tác đang hoạt động." };
    return { error: "Chưa gửi được email đặt lại mật khẩu. Vui lòng thử lại sau." };
  }
}

export async function changePartnerPasswordAction(_state: CommunityState, form: FormData): Promise<CommunityState> {
  const current = form.get("current_password");
  const next = form.get("new_password");
  const confirm = form.get("confirm_password");
  if (typeof current !== "string" || !current || current.length > 256) {
    return { error: "Nhập mật khẩu hiện tại." };
  }
  if (typeof next !== "string" || next.length < 10 || Buffer.byteLength(next) > 72) {
    return { error: "Mật khẩu mới cần từ 10 đến 72 ký tự." };
  }
  if (next !== confirm) return { error: "Mật khẩu xác nhận chưa khớp." };
  if (next === current) return { error: "Mật khẩu mới cần khác mật khẩu hiện tại." };
  try {
    const ok = await changePartnerPassword(current, next);
    if (!ok) return { error: "Mật khẩu hiện tại chưa đúng." };
    return { message: "Đã cập nhật mật khẩu thành công." };
  } catch {
    return { error: "Chưa đổi được mật khẩu. Vui lòng thử lại." };
  }
}

export async function partnerLogoutAction() {
  await signOutPartner();
  redirect("/cong-dong?phien=dang-xuat");
}

export async function submitPartnerApplicationAction(_state: CommunityState, form: FormData): Promise<CommunityState> {
  const name = field(form, "name");
  const email = field(form, "email").toLowerCase();
  const phone = field(form, "phone").replace(/[\s().-]/g, "");
  const farm = field(form, "farm_name");
  if (field(form, "company_site")) return { error: "Vui lòng tải lại trang và thử lại." };
  if (!name || name.length > 80) return { error: "Nhập họ tên từ 1 đến 80 ký tự." };
  if (!emailAddress.test(email) || email.length > 254) return { error: "Nhập địa chỉ email hợp lệ." };
  if (!/^\+?\d{8,15}$/.test(phone)) return { error: "Nhập số điện thoại hợp lệ." };
  if (farm.length > 100) return { error: "Tên trang trại tối đa 100 ký tự." };
  try {
    if (await partnerSession()) return { error: "Bạn đã đăng nhập bằng tài khoản đối tác." };
    if (!await acceptPublicForm("partner-application")) return { error: "Bạn đã gửi nhiều yêu cầu. Vui lòng thử lại sau ít phút." };
    await applyAsPartner({ display_name: name, email, phone, farm_name: farm });
  } catch {
    return { error: "Chưa gửi được đăng ký. Vui lòng thử lại sau." };
  }
  revalidatePath("/quan-tri/doi-tac");
  revalidatePath("/quan-tri");
  return { message: "Đã tiếp nhận đăng ký. Nếu được duyệt, bạn sẽ nhận email hướng dẫn đặt mật khẩu." };
}

export async function reviewPartnerApplicationAction(_state: CommunityState, form: FormData): Promise<CommunityState> {
  await requireAdmin();
  const id = field(form, "id");
  const decision = field(form, "decision");
  if (!uuid.test(id) || !["approved", "declined", "retry", "reapprove"].includes(decision)) return { error: "Yêu cầu không hợp lệ." };
  try {
    const application = await reviewPartnerApplication(
      id,
      decision === "declined" ? "declined" : "approved",
      decision === "retry",
      decision === "reapprove",
    );
    if (!application) return { error: "Đăng ký đã được xử lý. Tải lại trang để xem trạng thái mới." };
    if (decision === "declined") return { message: "Đã từ chối đăng ký." };
    try {
      const inviteLink = await invitePartner(application.email, application.display_name, { farmName: application.farm_name });
      return { message: inviteLink ? "Đã duyệt đăng ký và tạo lời mời thử." : "Đã duyệt đăng ký và gửi email kích hoạt.", inviteLink };
    } catch (error) {
      if (reason(error) === "PARTNER_EXISTS") return { message: "Đăng ký đã duyệt. Email này đã có trong danh sách đối tác." };
      if (reason(error) === "INVITE_PENDING") {
        return { error: "Đã duyệt và tạo tài khoản. Thư chưa gửi được. Chọn Gửi lại lời mời ở danh sách đối tác." };
      }
      return { error: "Đã duyệt đăng ký. Chưa tạo được lời mời, hãy kiểm tra cấu hình email rồi thử gửi lại." };
    }
  } catch {
    return { error: "Chưa lưu được quyết định. Vui lòng thử lại." };
  } finally {
    revalidatePath("/quan-tri/doi-tac");
    revalidatePath("/quan-tri");
  }
}

export async function acceptInviteAction(_state: CommunityRecoveryState, form: FormData): Promise<CommunityRecoveryState> {
  const token = field(form, "token");
  const type = field(form, "type");
  const password = form.get("password");
  if (!/^[A-Za-z0-9_-]{16,256}$/.test(token) || (type !== "invite" && type !== "recovery")) {
    return { linkInvalid: true, error: "Liên kết không hợp lệ. Vui lòng yêu cầu liên kết mới." };
  }
  if (typeof password !== "string" || password.length < 10 || Buffer.byteLength(password) > 72) {
    return { error: "Mật khẩu cần từ 10 đến 72 ký tự." };
  }
  if (password !== form.get("confirm_password")) {
    return { error: "Mật khẩu xác nhận chưa khớp." };
  }
  let account: Awaited<ReturnType<typeof acceptPartnerInvite>>;
  try {
    account = await acceptPartnerInvite(token, type, password);
    if (!account) {
      return { linkInvalid: true, error: "Liên kết đã sử dụng hoặc hết hạn. Vui lòng yêu cầu liên kết mới." };
    }
  } catch (error) {
    if (authRateLimited(error)) return { error: "Bạn đã thử nhiều lần. Vui lòng thử lại sau ít phút." };
    return { error: "Chưa đặt được mật khẩu. Hãy thử lại ở trang này. Nếu liên kết đã hết hạn, bạn có thể yêu cầu liên kết mới." };
  }
  redirect(account === "member" ? "/cong-dong" : "/cong-dong/bai-cua-toi");
}

export async function invitePartnerAction(_state: CommunityState, form: FormData): Promise<CommunityState> {
  await requireAdmin();
  const email = field(form, "email").toLowerCase();
  const name = field(form, "name");
  const id = field(form, "resend");
  if (id ? !uuid.test(id) : (!emailAddress.test(email) || email.length > 254 || !name || name.length > 80)) {
    return { error: "Nhập địa chỉ email hợp lệ và tên hiển thị tối đa 80 ký tự." };
  }
  try {
    const inviteLink = await invitePartner(email, name, { resendId: id || undefined });
    revalidatePath("/quan-tri/doi-tac");
    return { message: inviteLink ? "Đã tạo lời mời thử trên máy." : "Đã gửi thư mời.", inviteLink };
  } catch (error) {
    if (reason(error) === "INVITE_ORIGIN") return { error: "Website chưa gửi được thư mời. Báo người phụ trách website để bật tính năng này." };
    if (reason(error) === "PARTNER_EXISTS") return { error: "Email đã có trong danh sách đối tác. Với lời mời đang chờ, dùng Gửi lại." };
    if (reason(error) === "INVITE_PENDING") {
      revalidatePath("/quan-tri/doi-tac");
      return { error: "Đã thêm đối tác vào danh sách, nhưng thư mời chưa gửi được. Chọn Gửi lại lời mời bên cạnh tên đối tác." };
    }
    return { error: "Chưa gửi được thư mời. Thử lại sau ít phút. Nếu vẫn lỗi, báo người phụ trách website." };
  }
}

export async function partnerAccessAction(_state: CommunityState, form: FormData): Promise<CommunityState> {
  await requireAdmin();
  const id = field(form, "id");
  const value = field(form, "active");
  if (!uuid.test(id) || (value !== "on" && value !== "off")) return { error: "Yêu cầu không hợp lệ." };
  try {
    await setPartnerAccess(id, value === "on");
    refreshCommunity();
    revalidatePath("/quan-tri/doi-tac");
    return { message: value === "on" ? "Đã bật quyền đăng." : "Đã tắt quyền đăng." };
  } catch {
    return { error: "Trạng thái đối tác đã thay đổi. Tải lại trang và thử lại." };
  }
}

export async function saveProfileAction(_state: CommunityState, form: FormData): Promise<CommunityState> {
  const admin = form.get("admin_edit") === "1";
  if (admin) await requireAdmin();
  const id = admin ? field(form, "id") : (await requireCommunityProfile()).user_id;
  const display = field(form, "display_name");
  const farm = field(form, "farm_name");
  const bio = field(form, "bio");
  if (!uuid.test(id) || !display || display.length > 80 || farm.length > 100 || bio.length > 500) {
    return { error: "Nhập tên hiển thị tối đa 80 ký tự, tên trại tối đa 100 ký tự và giới thiệu tối đa 500 ký tự." };
  }
  const file = form.get("avatar");
  try {
    await savePartnerProfile(id, { display_name: display, farm_name: farm, bio }, file instanceof File && file.size ? file : null,
      form.get("remove_avatar") === "1", admin ? form.get("profile_hidden") === "1" : undefined);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Chưa lưu được hồ sơ." };
  }
  refreshCommunity();
  revalidatePath(partnerProfilePath(id));
  revalidatePath("/cong-dong/ho-so");
  revalidatePath("/quan-tri/doi-tac");
  revalidatePath(`/quan-tri/doi-tac/${id}`);
  return { message: "Đã lưu hồ sơ." };
}

export async function submitPostAction(_state: CommunityState, form: FormData): Promise<CommunityState> {
  return submitCommunityPost(form, { partner: await requirePartner() });
}

export async function publishAdminCommunityPostAction(_state: CommunityState, form: FormData): Promise<CommunityState> {
  const admin = await requireAdmin();
  return submitCommunityPost(form, { adminId: admin.userId });
}

async function submitCommunityPost(form: FormData, actor: { adminId: string } | { partner: Awaited<ReturnType<typeof requirePartner>> }) {
  const admin = "adminId" in actor;
  const author = admin ? actor.adminId : actor.partner.user_id;
  const id = field(form, "id");
  const submittedTitle = form.has("title") ? field(form, "title").replace(/\s+/gu, " ") : undefined;
  const body = field(form, "body");
  const topic = field(form, "topic") || "nhat-ky";
  const videoFile = field(form, "video_file");
  const rawRevision = field(form, "revision");
  const revision = Number(rawRevision);
  if (!uuid.test(id) || !/^\d{1,9}$/.test(rawRevision)) return { error: "Bài viết không hợp lệ." };
  if (submittedTitle && submittedTitle.length > communityTitleLimit) return { error: `Tiêu đề tối đa ${communityTitleLimit} ký tự.` };
  if (body.length > 6000 || !Object.hasOwn(topics, topic)) {
    return { error: "Chọn chủ đề hợp lệ và nhập nội dung tối đa 6.000 ký tự." };
  }
  const existing = revision ? await (admin ? communityPostForAdmin(id) : partnerPost(author, id)) : null;
  if (revision && (!existing || existing.revision !== revision || existing.review_state === "pending" ||
    (admin && (!existing.admin_author_id || existing.review_state === "deleted")))) {
    return { error: "Bài đã thay đổi hoặc đang chờ duyệt. Mở lại bài trước khi gửi." };
  }
  const previous = existing?.pending ?? existing?.approved;
  const title = submittedTitle ?? previous?.title;
  const link = !videoFile && field(form, "keep_video") === "1" ? previous?.video || null : null;
  const keeps = new Set(form.getAll("keep_image").filter((file): file is string => typeof file === "string"));
  const images = previous?.images.filter((file) => keeps.has(file)) ?? [];
  const imageSizes = Object.fromEntries(images.map((file) => [file, previous?.image_sizes?.[file] ?? 0]));
  const files = form.getAll("images").filter((file): file is File => file instanceof File && file.size > 0);
  if (!body && !images.length && !files.length && !videoFile && !link) {
    return { error: "Viết nội dung hoặc thêm ảnh, video trước khi gửi." };
  }
  const totalBytes = Object.values(imageSizes).reduce((sum, size) => sum + size, 0) + files.reduce((sum, file) => sum + file.size, 0);
  if (images.length + files.length > 3 || totalBytes > 3 * 1024 * 1024) {
    return { error: "Mỗi bài tối đa 3 ảnh, tổng dung lượng tối đa 3 MB." };
  }
  if (videoFile && (!communityVideoFilename.test(videoFile) || (videoFile !== previous?.video_file &&
    !await checkCommunityVideo(existing?.admin_author_id ?? author, id, videoFile).catch(() => false)))) {
    return { error: "Video MP4 chưa tải xong hoặc không hợp lệ. Vui lòng tải lại." };
  }
  let uploads;
  try {
    uploads = await Promise.all(files.map(imageFile));
  } catch (error) {
    return { error: typeof reason(error) === "string" && reason(error) ? String(reason(error)) : "Ảnh đính kèm không hợp lệ." };
  }
  const base = dupeKey((title || body).slice(0, 120)).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 64) || "bai-viet";
  const slug = existing?.slug || base + "-" + id.replaceAll("-", "").slice(0, 12);
  const content = { title: title || undefined, body, topic: topic as Topic, video: link,
    video_file: videoFile || null, images, image_sizes: imageSizes };
  try {
    if (admin) await saveAdminCommunityPost(author, id, slug, revision, content, uploads);
    else await savePost(actor.partner, id, slug, revision, content, uploads);
  } catch (error) {
    if (reason(error) === "PARTNER_INACTIVE") return { error: "Tài khoản đã bị tắt quyền đăng bài." };
    if (admin) return { error: "Chưa lưu được bài hoặc bài vừa thay đổi. Kiểm tra danh sách Kiểm duyệt trước khi thử lại." };
    return { error: "Chưa gửi được bài. Kiểm tra Bài viết của tôi trước khi thử lại." };
  }
  if (admin) {
    refreshCommunity();
    redirect(`/quan-tri/kiem-duyet/${id}?da-luu=1`);
  }
  revalidatePath("/cong-dong/bai-cua-toi");
  revalidatePath("/quan-tri/kiem-duyet");
  revalidatePath("/quan-tri");
  await scheduleAIReview({ kind: "post", id, revision: revision + 1 }).catch(() => undefined);
  redirect("/cong-dong/bai-cua-toi?da-gui=1");
}

export async function deleteOwnPostAction(_state: CommunityState, form: FormData): Promise<CommunityState> {
  const partner = await requirePartner();
  const id = field(form, "id");
  const revision = Number(field(form, "revision"));
  if (!uuid.test(id) || !Number.isSafeInteger(revision) || revision < 1) {
    return { error: "Bài viết không hợp lệ." };
  }
  try {
    const deleted = await partnerDeletePost(partner.user_id, id, revision);
    if (!deleted) return { error: "Bài viết đã thay đổi. Vui lòng tải lại trang." };
    refreshCommunity();
    revalidatePath("/quan-tri");
    return { message: "Đã xóa bài viết." };
  } catch (error) {
    if (reason(error) === "PARTNER_INACTIVE") return { error: "Tài khoản đã bị tắt quyền đăng bài." };
    return { error: "Chưa xóa được bài viết. Vui lòng thử lại." };
  }
}

export async function postDecisionAction(_state: CommunityState, form: FormData): Promise<CommunityState> {
  await requireAdmin();
  const id = field(form, "id");
  const revision = Number(field(form, "revision"));
  const decision = field(form, "decision");
  const note = field(form, "reason");
  if (!uuid.test(id) || !Number.isSafeInteger(revision) || revision < 1 || !moderation.has(decision)) {
    return { error: "Yêu cầu duyệt bài không hợp lệ." };
  }
  if (decision === "return" && (!note || note.length > 500)) return { error: "Nhập lý do trả bài tối đa 500 ký tự." };
  try {
    await moderatePost(id, revision, decision as PostDecision, note);
    refreshCommunity();
  } catch {
    return { error: "Chưa lưu được quyết định. Tải lại bài để xem trạng thái mới nhất." };
  }
  if (decision === "delete") redirect("/quan-tri/kiem-duyet");
  return { message: "Đã lưu quyết định kiểm duyệt." };
}

export async function loadFeedComments(id: string, offset: number) {
  if (typeof id !== "string" || !uuid.test(id) || !Number.isSafeInteger(offset) || offset < 0 || offset > 100000) {
    return { error: "Không tải được bình luận cho bài này." };
  }
  try {
    const comments = await publishedComments(id, offset, feedCommentPageSize + 1);
    const member = await communityMemberSession().catch(() => null);
    return { comments: await withOwnComments(id, comments.slice(0, feedCommentPageSize), member?.id), hasMore: comments.length > feedCommentPageSize };
  } catch {
    return { error: "Chưa tải được bình luận. Vui lòng thử lại." };
  }
}

export async function loadCommentReplies(id: string, parentId: string, offset: number) {
  if (typeof id !== "string" || !uuid.test(id) || typeof parentId !== "string" || !uuid.test(parentId) ||
    !Number.isSafeInteger(offset) || offset < 0 || offset > 100000) return { error: "Không tải được phản hồi cho bình luận này." };
  try {
    const replies = await publishedCommentReplies(id, parentId, offset, commentReplyPageSize + 1);
    const member = await communityMemberSession().catch(() => null);
    return { replies: await withOwnComments(id, replies.slice(0, commentReplyPageSize), member?.id), hasMore: replies.length > commentReplyPageSize };
  } catch {
    return { error: "Chưa tải được phản hồi. Vui lòng thử lại." };
  }
}

export async function ownCommentAction(_state: CommunityState, form: FormData): Promise<CommunityState> {
  const id = field(form, "comment_id");
  const postId = field(form, "post_id");
  const intent = field(form, "intent");
  const body = field(form, "body");
  if (!uuid.test(id) || !uuid.test(postId) || (intent !== "edit" && intent !== "delete")) return { error: "Thao tác không hợp lệ." };
  const member = await communityMemberSession();
  if (!member) return { error: "Đăng nhập để quản lý bình luận của bạn." };
  if (intent === "edit" && (!body || body.length > 800 || blockedCommunityComment(body))) return { error: "Nhập nội dung phù hợp từ 1 đến 800 ký tự." };
  try {
    if (!await acceptPublicForm("community-comment")) return { error: "Bạn thao tác quá nhanh. Hãy thử lại sau ít phút." };
    const revision = await writeOwnComment(postId, id, member.id, intent === "delete" ? null : body);
    if (revision === null) return { error: "Bình luận không còn khả dụng để chỉnh sửa." };
    if (intent === "edit") await scheduleAIReview({ kind: "comment", id, revision }).catch(() => undefined);
    after(() => {
      revalidateTag(publicCommunityFeedTag, { expire: 0 });
      revalidateTag(publicCommunityJournalTag, { expire: 0 });
    });
    return { message: intent === "delete" ? "Đã xóa bình luận." : "Đã gửi bình luận đã sửa để duyệt." };
  } catch { return { error: "Chưa cập nhật được bình luận. Vui lòng thử lại." }; }
}

export async function readOwnPendingComments(postId: string, parentId: string | null) {
  if (typeof postId !== "string" || !uuid.test(postId) ||
    (parentId !== null && (typeof parentId !== "string" || !uuid.test(parentId)))) return [];
  const member = await communityMemberSession().catch(() => null);
  return member ? ownPendingComments(postId, member.id, parentId) : [];
}

export async function readCommentPublications(postId: string, ids: string[]): Promise<CommentPublication[]> {
  if (typeof postId !== "string" || !uuid.test(postId) || !Array.isArray(ids) || !ids.length || ids.length > 10 ||
    !ids.every(id => typeof id === "string" && uuid.test(id))) return [];
  const member = await communityMemberSession().catch(() => null);
  if (!member) return [];
  return commentPublications(postId, [...new Set(ids)], member.id);
}

export async function commentAction(_state: CommentSubmission, form: FormData): Promise<CommentSubmission> {
  const id = field(form, "id");
  const body = field(form, "body");
  const parentId = field(form, "parent_id");
  if (!uuid.test(id) || (parentId && !uuid.test(parentId)) || field(form, "company_site")) {
    return { error: "Vui lòng tải lại trang và thử lại." };
  }
  try {
    const member = await communityMemberSession();
    if (!member) return { error: "Bạn cần đăng nhập để bình luận." };
    if (!body || body.length > 800) return { error: "Nhập bình luận từ 1 đến 800 ký tự." };
    const name = member.displayName.trim().slice(0, 60) || "Thành viên";
    if (!await acceptPublicForm("community-comment")) return { error: "Bạn đã gửi nhiều bình luận. Vui lòng thử lại sau ít phút." };
    if (blockedCommunityComment(body)) return { error: "Bình luận có từ ngữ không phù hợp. Bạn có thể chỉnh sửa và gửi lại." };
    const commentId = await (parentId ? addCommunityComment(id, member.id, name, body, parentId) : addCommunityComment(id, member.id, name, body));
    if (commentId) await scheduleAIReview({ kind: "comment", id: commentId, revision: 0 }).catch(() => undefined);
    after(() => {
      revalidatePath("/quan-tri/kiem-duyet");
      revalidatePath("/quan-tri");
    });
    return { commentId: commentId ?? undefined,
      message: parentId ? "Đã gửi phản hồi. Phản hồi sẽ xuất hiện sau khi được duyệt." : "Đã gửi bình luận. Bình luận sẽ xuất hiện sau khi được duyệt." };
  } catch (error) {
    if (reason(error) === "COMMENT_PARENT_UNAVAILABLE") return { error: "Bình luận gốc không còn công khai để trả lời." };
    return { error: "Chưa gửi được bình luận. Kiểm tra bài còn công khai và thử lại." };
  }
}

export async function commentDecisionAction(_state: CommunityState, form: FormData): Promise<CommunityState> {
  await requireAdmin();
  const id = field(form, "id");
  const decision = field(form, "decision");
  const revision = Number(field(form, "revision"));
  if (!uuid.test(id) || !Number.isSafeInteger(revision) || revision < 0 || !["approved", "hidden", "deleted"].includes(decision)) return { error: "Thao tác không hợp lệ." };
  try {
    await moderateCommunityComment(id, decision as CommentDecision, revision);
    refreshCommunity();
    return { message: "Đã cập nhật bình luận." };
  } catch {
    return { error: "Chưa cập nhật được bình luận. Tải lại trang và thử lại." };
  }
}

export async function likeAction(_state: CommunityState, form: FormData): Promise<CommunityState> {
  const id = field(form, "id");
  const slug = field(form, "slug");
  const liked = field(form, "liked");
  if (!uuid.test(id) || !/^[a-z0-9][a-z0-9-]{0,100}$/.test(slug) || !["on", "off"].includes(liked)) {
    return { error: "Bài viết không hợp lệ." };
  }
  try {
    if (!await communityMemberSession()) return { error: "Bạn cần đăng nhập để thả tim." };
    if (!await acceptPublicForm("community-like")) return { error: "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút." };
    await setCommunityLike(id, liked === "on");
    updateTag(publicCommunityFeedTag);
    revalidatePath(postPath(slug));
    revalidatePath("/cong-dong");
    revalidatePath("/cong-dong/doi-tac/[id]", "page");
    return {};
  } catch {
    return { error: "Chưa lưu được lượt thích." };
  }
}
