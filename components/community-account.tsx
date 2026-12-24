"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { partnerLogoutAction } from "@/app/community-actions";
import { partnerAvatarPath } from "@/lib/community";

type Account = { id: string; displayName: string; avatar?: string | null; admin?: true };

export function CommunityAccount({ account }: { account: Account }) {
  return <details className="community-account">
    <summary>
      {account.avatar ? <img src={partnerAvatarPath(account.id, account.avatar)} alt="" width={27} height={27} /> :
        <span className="comment-initial" aria-hidden="true">{account.displayName.trim().slice(0, 1).toUpperCase()}</span>}
      <span>{account.displayName}</span>
    </summary>
    <div className="community-account-menu">
      {account.admin ? <>
        <Link href="/quan-tri">Về Quản trị</Link>
        <Link href="/quan-tri/tai-khoan">Đổi mật khẩu quản trị</Link>
      </> : <>
        <Link href="/cong-dong/ho-so">Hồ sơ của tôi</Link>
        <Link href="/cong-dong/bai-cua-toi">Bài viết của tôi</Link>
        <Link href="/cong-dong/ho-so#doi-mat-khau">Đổi mật khẩu</Link>
      </>}
      <form action={partnerLogoutAction}><button className="link-button">Đăng xuất</button></form>
    </div>
  </details>;
}

export function HeaderCommunityAccount() {
  const path = usePathname();
  const query = useSearchParams();
  const [account, setAccount] = useState<Account | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/community/account", { signal: controller.signal }).then(response => response.ok ? response.json() : null)
      .then(result => { if (!controller.signal.aborted) setAccount(result); }).catch(() => {});
    return () => controller.abort();
  }, [path, query]);
  return account ? <CommunityAccount key={path} account={account} /> : null;
}
