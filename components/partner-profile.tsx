"use client";

import { useActionState, useState } from "react";
import { saveProfileAction } from "@/app/community-actions";
import { partnerAvatarPath, type PartnerProfile } from "@/lib/community";
import { useObjectUrl } from "./community-video-upload";

export function ProfileAvatar({ profile, src }: { profile: Pick<PartnerProfile, "user_id" | "avatar_file" | "display_name">; src?: string }) {
  const image = src || (profile.avatar_file ? partnerAvatarPath(profile.user_id, profile.avatar_file) : "");
  return image ? <img className="profile-avatar" src={image} alt="Ảnh đại diện" width={88} height={88} /> :
    <span className="profile-avatar profile-initials" aria-hidden="true">{profile.display_name.trim().split(/\s+/).slice(-2)
      .map((word) => word[0]?.toUpperCase()).join("") || "ĐT"}</span>;
}

export function ProfileForm({ profile, admin = false }: { profile: PartnerProfile; admin?: boolean }) {
  const [state, action, pending] = useActionState(saveProfileAction, {});
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [farmName, setFarmName] = useState(profile.farm_name);
  const [bio, setBio] = useState(profile.bio);
  const [profileHidden, setProfileHidden] = useState(profile.profile_hidden);
  const [photo, setPhoto] = useState<File | null>(null);
  const [remove, setRemove] = useState(false);
  const preview = useObjectUrl(photo);
  return <form className="form profile-form" action={action}>
    {admin && <><input type="hidden" name="admin_edit" value="1" /><input type="hidden" name="id" value={profile.user_id} /></>}
    <div className="profile-image-field">
      <ProfileAvatar profile={{ ...profile, display_name: displayName || profile.display_name, avatar_file: remove ? null : profile.avatar_file }} src={preview} />
      <div>
        <label className="field">Ảnh đại diện
          <input name="avatar" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => {
            setPhoto(event.target.files?.[0] ?? null);
            setRemove(false);
          }} />
          <small>JPG, PNG hoặc WebP, tối đa 2 MB.</small>
        </label>
        {profile.avatar_file && <label className="profile-check"><input type="checkbox" name="remove_avatar" value="1"
          checked={remove} onChange={(event) => setRemove(event.target.checked)} /> Gỡ ảnh hiện tại</label>}
      </div>
    </div>
    <label className="field">Tên hiển thị<input name="display_name" required maxLength={80} value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></label>
    <label className="field">Tên trại<input name="farm_name" maxLength={100} value={farmName} onChange={(event) => setFarmName(event.target.value)} /></label>
    <label className="field">Giới thiệu<textarea name="bio" rows={4} maxLength={500} value={bio} onChange={(event) => setBio(event.target.value)} /></label>
    {admin && <label className="profile-check"><input type="checkbox" name="profile_hidden" value="1"
      checked={profileHidden} onChange={(event) => setProfileHidden(event.target.checked)} /> Ẩn hồ sơ với các đối tác khác</label>}
    {state.error && <p className="form-message error-message" role="alert">{state.error}</p>}
    {state.message && <p className="form-message success-message" role="status">{state.message}</p>}
    <button className="button" disabled={pending}>{pending ? "Đang lưu…" : "Lưu hồ sơ"}</button>
  </form>;
}
