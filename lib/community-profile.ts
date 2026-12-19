import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { adminSession } from "./auth";
import { communityProfileSession } from "./community-auth";
import { localCommunityProfileImage, localPartnerProfile, localSaveProfile } from "./community-local";
import type { PartnerProfile, ProfileFields } from "./community";
import { localDemo } from "./config";
import { serviceDatabase } from "./supabase";
import { imageFile } from "./validation";

const bucket = "community-avatars";

async function loadProfile(id: string) {
  if (localDemo()) return localPartnerProfile(id);
  const { data, error } = await serviceDatabase().from("community_partners")
    .select("user_id,email,status,display_name,farm_name,bio,avatar_file,profile_hidden").eq("user_id", id).maybeSingle();
  if (error) throw error;
  return data as PartnerProfile | null;
}

export async function partnerProfile(id: string) {
  const partner = await communityProfileSession().catch(() => null);
  const admin = !partner || partner.user_id !== id ? await adminSession().catch(() => null) : null;
  const profile = await loadProfile(id);
  const privateView = Boolean(admin || partner?.user_id === id);
  if (!profile || (!privateView && (profile.status !== "active" || profile.profile_hidden))) return null;
  return {
    profile: privateView ? profile : { ...profile, email: "" },
    privateView,
  };
}

async function removeAvatar(id: string, file: string) {
  if (localDemo()) await unlink(localCommunityProfileImage(id, file)).catch(() => {});
  else await serviceDatabase().storage.from(bucket).remove([`${id}/${file}`]).catch(() => {});
}

export async function savePartnerProfile(id: string, fields: Omit<ProfileFields, "avatar_file">, photo: File | null,
  remove: boolean, hidden?: boolean) {
  const admin = hidden !== undefined ? await adminSession() : null;
  const partner = hidden === undefined ? await communityProfileSession() : null;
  if (!admin && partner?.user_id !== id) throw new Error("Không có quyền sửa hồ sơ này.");
  const previous = await loadProfile(id);
  if (!previous) throw new Error("Không tìm thấy hồ sơ đối tác.");
  let uploaded: string | null = null;
  if (photo) {
    const parsed = await imageFile(photo);
    uploaded = `${randomUUID()}.${parsed.ext}`;
    if (localDemo()) {
      const path = localCommunityProfileImage(id, uploaded);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, parsed.data, { flag: "wx" });
    } else {
      const { error } = await serviceDatabase().storage.from(bucket).upload(`${id}/${uploaded}`, parsed.data, { contentType: parsed.mime });
      if (error) throw new Error("Chưa tải được ảnh đại diện.");
    }
  }

  const avatar = uploaded ?? (remove ? null : previous.avatar_file);
  const changes = { ...fields, avatar_file: avatar };
  let saved: boolean;
  if (localDemo()) saved = localSaveProfile(id, changes, previous.avatar_file, Boolean(admin), hidden);
  else {
    let query = serviceDatabase().from("community_partners").update(admin ? { ...changes, profile_hidden: hidden } : changes).eq("user_id", id);
    query = previous.avatar_file ? query.eq("avatar_file", previous.avatar_file) : query.is("avatar_file", null);
    if (!admin) query = query.neq("status", "invited");
    const { data, error } = await query.select("user_id").maybeSingle();
    if (error) throw new Error("Chưa lưu được hồ sơ. Hãy thử lại.");
    saved = Boolean(data);
  }
  if (!saved) {
    if (uploaded) await removeAvatar(id, uploaded);
    throw new Error("Hồ sơ đã thay đổi. Tải lại trang rồi thử lưu.");
  }
  if (previous.avatar_file && previous.avatar_file !== avatar) await removeAvatar(id, previous.avatar_file);
}

export async function readProfileAvatar(id: string, file: string) {
  const result = await partnerProfile(id);
  if (result?.profile.avatar_file !== file) return null;
  const isPublic = result.profile.status === "active" && !result.profile.profile_hidden;
  if (localDemo()) {
    const ext = file.split(".").at(-1);
    const bytes = await readFile(localCommunityProfileImage(id, file)).catch(() => null);
    return bytes ? { blob: new Blob([bytes], { type: ext === "jpg" ? "image/jpeg" : `image/${ext}` }), isPublic } : null;
  }
  const { data } = await serviceDatabase().storage.from(bucket).download(`${id}/${file}`);
  return data ? { blob: data, isPublic } : null;
}
