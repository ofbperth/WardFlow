"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { dischargePatientWithSummaryAction } from "@/app/actions";
import { loadPatientActivityAction, loadPatientDischargeDraftAction } from "@/app/patient-extras-actions";
import { formatDateTime, labelForActivityAction } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";

type ActivityItems = Awaited<ReturnType<typeof loadPatientActivityAction>>;
type DischargeDraft = NonNullable<Awaited<ReturnType<typeof loadPatientDischargeDraftAction>>>;

export function PatientActivityOnDemand({ patientId }: { patientId: string }) {
  const [items, setItems] = useState<ActivityItems | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  if (items) {
    return items.length ? <ul className="space-y-2">
      {items.map((item) => <li key={item.id} className="panel-subtle rounded-xl p-3 text-sm">
        <div className="flex flex-wrap justify-between gap-2">
          <strong>{item.actorName}</strong><span className="text-xs text-muted">{formatDateTime(item.createdAt)}</span>
        </div>
        <p className="text-muted">{labelForActivityAction(item.action)}</p>
      </li>)}
    </ul> : <p className="text-sm text-muted">ยังไม่มีกิจกรรม</p>;
  }
  return <div>
    {failed && <p role="alert" className="mb-2 text-sm text-red-700">โหลดประวัติไม่สำเร็จ</p>}
    <button type="button" className="button-secondary" disabled={pending} onClick={() => {
      setFailed(false);
      startTransition(async () => {
        try { setItems(await loadPatientActivityAction(patientId)); }
        catch { setFailed(true); }
      });
    }}>{pending ? "กำลังโหลด…" : failed ? "ลองโหลดประวัติอีกครั้ง" : "เปิดประวัติกิจกรรม"}</button>
  </div>;
}

export function PatientDischargeDraftOnDemand({ patientId, onPendingChange }: { patientId: string; onPendingChange: (pending: boolean) => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const router = useRouter();
  const [draft, setDraft] = useState<DischargeDraft | null>(null);
  const [status, setStatus] = useState<"loading" | "failed" | "ready">("loading");
  const [attempt, setAttempt] = useState(0);
  const request = useRef<{ patientId: string; attempt: number; pending: ReturnType<typeof loadPatientDischargeDraftAction> } | null>(null);
  // This child only mounts while the existing discharge editor is open.
  useEffect(() => {
    let active = true;
    if (request.current?.patientId !== patientId || request.current.attempt !== attempt) {
      request.current = { patientId, attempt, pending: loadPatientDischargeDraftAction(patientId) };
    }
    void request.current.pending.then((result) => {
      if (!active) return;
      if (result) { setDraft(result); setStatus("ready"); }
      else setStatus("failed");
    }).catch(() => { if (active) setStatus("failed"); });
    return () => { active = false; };
  }, [patientId, attempt]);
  if (status === "loading") return <p role="status" className="text-sm">กำลังโหลดร่างใบจำหน่าย…</p>;
  if (!draft || status === "failed") return <div>
    <p role="alert" className="text-sm text-red-700">เปิดร่างใบจำหน่ายไม่ได้ ลองอีกครั้งหรือกลับเข้าหน้าคนไข้</p>
    <button type="button" className="button-secondary mt-2" onClick={() => {
      setStatus("loading"); setAttempt((n) => n + 1);
    }}>ลองอีกครั้ง</button>
  </div>;
  return <form className="space-y-3" onSubmit={async (event) => {
    event.preventDefault();
    if (inFlight.current) return;
    const data = new FormData(event.currentTarget);
    inFlight.current = true;
    setPending(true);
    onPendingChange(true);
    setError("");
    try {
      const result = await dischargePatientWithSummaryAction(data);
      if (result.ok) {
        router.replace(`/discharged/${patientId}?discharge=success`);
        return;
      }
      setError(result.message);
    } catch {
      setError("ยังยืนยันการ D/C ไม่สำเร็จ กรุณาตรวจสถานะผู้ป่วยก่อนลองใหม่");
    }
    inFlight.current = false;
    setPending(false);
    onPendingChange(false);
  }}>
    <fieldset disabled={pending} className="space-y-3">
      <input type="hidden" name="patientId" value={patientId} />
      <input type="hidden" name="patientUpdatedAt" value={draft.patientUpdatedAt} />
      <div className="grid gap-3 md:grid-cols-3">
        <Snapshot label="Admit date" value={formatDateTime(draft.admitDate)} />
        <Snapshot label="Discharge date" value={formatDateTime(draft.dischargeDate)} />
        <Snapshot label="Length of stay" value={draft.lengthOfStay || "-"} />
      </div>
      <label className="block text-sm">Primary diagnosis
        <input className="mt-1 w-full rounded-[14px] border clinical-divider bg-white px-3 py-2 text-sm text-foreground outline-none transition focus:border-[color:var(--color-focus)] focus:ring-4 focus:ring-[color:var(--color-focus)]/10" name="primaryDiagnosis" defaultValue={draft.primaryDiagnosis} required />
      </label>
      {([["Hospital course", "hospitalCourse"], ["Plan", "plan"], ["Home medication", "homeMedication"]] as const).map(([label, key]) =>
        <label key={key} className="block text-sm">{label}
          <textarea className="mt-1 min-h-16 w-full rounded-[14px] border clinical-divider bg-white px-3 py-2 text-sm text-foreground outline-none transition focus:border-[color:var(--color-focus)] focus:ring-4 focus:ring-[color:var(--color-focus)]/10" rows={3} name={key} defaultValue={draft[key]} />
        </label>)}
      {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
      <button type="submit" disabled={pending} aria-busy={pending}
        className="button-accent inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-70">
        {pending ? <><LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" /> Discharging patient…</> : "Confirm discharge"}
      </button>
    </fieldset>
  </form>;
}

function Snapshot({ label, value }: { label: string; value: string }) {
  return <div className="panel-subtle rounded-xl p-3">
    <p className="text-xs text-muted">{label}</p><p className="text-sm font-medium">{value}</p>
  </div>;
}
