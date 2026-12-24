"use client";

import { useEffect, useRef, useState } from "react";
import { Film, X } from "lucide-react";
import type { Upload } from "tus-js-client";
import { communityVideoBucket, communityVideoLimit, postVideoPath } from "@/lib/community";

type Ticket = { file: string; localUrl?: string; endpoint?: string; path?: string; token?: string; apiKey?: string; error?: string };

export function useObjectUrl(file: File | null) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file) { setUrl(""); return; }
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  return url;
}

async function hasMp4Header(file: File) {
  try {
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    return header.length >= 12 && header[4] === 0x66 && header[5] === 0x74 && header[6] === 0x79 && header[7] === 0x70;
  } catch {
    return true;
  }
}

export function CommunityVideoUpload({ id, revision, initialFile, initialLink, official = false, onChange }: {
  id: string; revision: number; initialFile?: string | null; initialLink?: string | null; official?: boolean;
  onChange: (file: string, busy: boolean, keepLink: boolean, failed?: boolean) => void;
}) {
  const [current, setCurrent] = useState(initialFile || "");
  const [link, setLink] = useState(initialLink || "");
  const [selected, setSelected] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const objectUrl = useObjectUrl(selected);
  const transfer = useRef<Upload | null>(null);
  const request = useRef<XMLHttpRequest | null>(null);
  const sequence = useRef(0);

  function cancel() {
    sequence.current++;
    void transfer.current?.abort().catch(() => {});
    request.current?.abort();
    transfer.current = null;
    request.current = null;
  }
  useEffect(() => cancel, []);

  function clear() {
    cancel();
    setCurrent("");
    setLink("");
    setSelected(null);
    setProgress(null);
    setError("");
    onChange("", false, false, false);
  }

  async function upload(file: File) {
    const attempt = sequence.current;
    setError("");
    setProgress(0);
    onChange("", true, false, false);
    function fail(message: string) {
      if (sequence.current !== attempt) return;
      setError(message);
      setProgress(null);
      onChange("", true, false, true);
    }
    try {
      if (transfer.current) { transfer.current.start(); return; }
      const response = await fetch(official ? "/cong-dong/video?chinh-thuc=1" : "/cong-dong/video", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, revision, name: file.name, size: file.size }),
      });
      const ticket: Ticket = await response.json();
      if (sequence.current !== attempt) return;
      if (!response.ok) { fail(ticket.error || "Chưa tải được video."); return; }
      function completed() {
        if (sequence.current !== attempt) return;
        transfer.current = null;
        request.current = null;
        setCurrent(ticket.file);
        setProgress(null);
        onChange(ticket.file, false, false, false);
      }
      if (ticket.localUrl) {
        const xhr = new XMLHttpRequest();
        request.current = xhr;
        xhr.open("PUT", ticket.localUrl);
        xhr.upload.onprogress = ({ loaded, total }) => {
          if (total && sequence.current === attempt) setProgress(Math.round(loaded * 100 / total));
        };
        xhr.onload = () => {
          if (xhr.status === 204) completed();
          else fail(xhr.status === 415 ? "Tệp này không phải video MP4 hợp lệ." : "Tải video chưa xong. Vui lòng thử lại.");
        };
        xhr.onerror = () => fail("Mất kết nối. Bấm Tải lại để thử tiếp.");
        xhr.send(file);
        return;
      }
      if (!ticket.endpoint || !ticket.path || !ticket.token || !ticket.apiKey) {
        fail("Chưa nhận được quyền tải video. Vui lòng thử lại.");
        return;
      }

      const { Upload } = await import("tus-js-client");
      if (sequence.current !== attempt) return;
      const task = new Upload(file, {
        endpoint: ticket.endpoint,
        headers: { "x-signature": ticket.token, apikey: ticket.apiKey },
        metadata: { bucketName: communityVideoBucket, objectName: ticket.path, contentType: "video/mp4", cacheControl: "0" },
        chunkSize: 6 * 1024 * 1024, retryDelays: [0, 1000, 3000, 5000],
        uploadDataDuringCreation: true, storeFingerprintForResuming: false,
        onProgress: (sent, total) => { if (sequence.current === attempt && total) setProgress(Math.round(sent * 100 / total)); },
        onSuccess: completed,
        onError: (failure) => {
          const status = (failure as { originalResponse?: { getStatus(): number } }).originalResponse?.getStatus();
          if (sequence.current === attempt && status && [401, 403, 404, 410].includes(status)) transfer.current = null;
          fail("Tải video bị gián đoạn. Bấm Tải lại để tiếp tục.");
        },
      });
      transfer.current = task;
      task.start();
    } catch {
      fail("Không kết nối được để tải video. Vui lòng thử lại.");
    }
  }

  const preview = objectUrl || (current ? postVideoPath(id, current) : "");
  return <div className="community-video-upload">
    {!selected && !current && !link && <label className="button outline community-file">
      <Film size={17} aria-hidden="true" /> Video MP4
      <input type="file" accept="video/mp4,.mp4" aria-label="Thêm video MP4" onChange={async (event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (!file) return;
        if (!/\.mp4$/i.test(file.name) || file.size < 12 || file.size > communityVideoLimit) {
          setError("Chọn video định dạng MP4 tối đa 50 MB.");
          return;
        }
        if (!await hasMp4Header(file)) {
          setError("Tệp này không phải định dạng MP4 hợp lệ (nếu quay từ iPhone ở định dạng MOV, hãy chuyển sang MP4 trước khi tải).");
          return;
        }
        clear();
        setSelected(file);
        void upload(file);
      }} />
    </label>}
    {(preview || link || selected) && <div className="community-video-preview">
      {preview && <video src={preview} controls playsInline preload="metadata" aria-label="Xem trước video đính kèm" />}
      {link && <a className="inline-link" href={link} target="_blank" rel="noopener noreferrer">Xem video đã đính kèm</a>}
      {selected && <p className="dim">{selected.name}</p>}
      <button type="button" className="button outline" onClick={clear}><X size={16} aria-hidden="true" /> Gỡ video</button>
    </div>}
    {progress !== null && <div className="community-upload-progress" role="status">
      <progress max={100} value={progress} aria-label="Tiến trình tải video" /> <span>{progress}%</span>
    </div>}
    {error && <p className="form-message error-message" role="alert">{error}</p>}
    {error && selected && <button type="button" className="button outline" onClick={() => void upload(selected)}>Tải lại</button>}
  </div>;
}
