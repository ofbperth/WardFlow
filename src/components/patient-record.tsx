import { TaskStatusFields } from "@/components/task-status-fields";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ClipboardList } from "lucide-react";
import {
  dischargePatientWithSummaryAction,
  reorderProblemAction,
  saveHandoverAction,
  savePatientDetailAction,
  saveTaskAction,
  saveTaskUpdateAction,
  updateTaskStatusAction,
  transferPatientAction,
} from "@/app/actions";
import {
  ClinicalSaveForm,
  CopyTextButton,
  DischargeSummaryEditor,
  PatientEditor,
  PatientTransferEditor,
  ProblemCreator,
  TaskCreator,
} from "@/components/form-feedback";
import { RealtimeRefresh } from "@/components/realtime-refresh";
import { PatientUnderlyingNote } from "@/components/patient-underlying-note";
import {
  EmptyState,
  Field,
  GlassPanel,
  PageHeader,
  ProblemCards,
  SelectBox,
  StaffOptions,
  SubmitButton,
  SummaryGrid,
  TaskCards,
  TextArea,
  TextInput,
  Timeline,
} from "@/components/wardflow-ui";
import { requireAppSession } from "@/lib/auth";
import { canEditProgressNote } from "@/lib/progress-autosave";
import { formatDateTime, normalizePatientSexOption, labelForPrecaution, labelForPatientStatus } from "@/lib/utils";
import {
  getAssignableProfilesForWard,
  getDischargeDraft,
  getDischargeSummaryByPatientId,
  getPatientBundle,
  getProfiles,
  getTaskTemplates,
  getVisibleWards,
} from "@/lib/wardflow";

export async function PatientRecord({
  params,
  searchParams,
  archived = false,
}: {
  params: Promise<{ patientId: string }>;
  searchParams?: Promise<{ discharge?: string }>;
  archived?: boolean;
}) {
  const session = await requireAppSession();
  const { patientId } = await params;
  const [bundle, profiles, templates, dischargeDraft, visibleWards] = await Promise.all([
    getPatientBundle(session, patientId),
    getProfiles(session),
    getTaskTemplates(session),
    getDischargeDraft(session, patientId),
    getVisibleWards(session),
  ]);

  if (!bundle) {
    return <EmptyState title="Patient not found" body="Patient is unavailable in your current scope." />;
  }

  const discharged = bundle.patient.lifecycle === "discharged";
  if (discharged && !archived) redirect(`/discharged/${patientId}`);
  if (!discharged && archived) redirect(`/patients/${patientId}`);
  const dischargeSummary = discharged ? await getDischargeSummaryByPatientId(session, patientId) : null;
  const dischargeConfirmed = discharged && (await searchParams)?.discharge === "success";

  const taskProfiles = await getAssignableProfilesForWard(session, bundle.patient.wardId);
  const defaultTaskOwnerId = taskProfiles.some((profile) => profile.id === session.profile.id)
    ? session.profile.id
    : "";

  const isAssignedWard = session.profile.wardAssignment === bundle.patient.wardId;
  const canManagePatient = !discharged && (session.profile.role === "admin" || session.profile.role === "resident");
  const canEditClinical =
    !discharged && (session.profile.role === "admin" || session.profile.role === "resident" || isAssignedWard);
  const canEditTaskWorkflow =
    !discharged && (session.profile.role === "admin" ||
    session.profile.role === "resident" ||
    (session.profile.role === "student" && isAssignedWard));
  const canEditProgress = !discharged && canEditProgressNote(session.profile, bundle.patient.wardId);
  const transferWards = visibleWards.filter((ward) => ward.id !== bundle.patient.wardId);

  return (
    <div className="patient-page-layout min-w-0 space-y-4 md:space-y-5">
      <RealtimeRefresh
        channel={`patient-${patientId}`}
        filters={[
          { schema: "public", table: "patients", filter: `id=eq.${patientId}` },
          { schema: "public", table: "problems", filter: `patient_id=eq.${patientId}` },
          { schema: "public", table: "problem_progress_entries" },
          { schema: "public", table: "ward_tasks", filter: `patient_id=eq.${patientId}` },
          { schema: "public", table: "task_updates" },
          { schema: "public", table: "handover_notes", filter: `patient_id=eq.${patientId}` },
        ]}
      />

      <PageHeader
        className="patient-operational-header"
        compact
        title={`${bundle.patient.displayName} · Bed ${bundle.patient.bed}`}
        subtitle={
          <>
            <span className="flex flex-wrap items-center gap-x-2 text-lg font-semibold leading-7 text-foreground tabular-nums">
              <span className="inline-flex max-w-full items-center">
                <span className="min-w-0 break-words">HN {bundle.patient.hospitalNumber?.trim() || "ยังไม่ระบุ"}</span>
                <CopyTextButton
                  text={bundle.patient.hospitalNumber?.trim() || ""}
                  iconOnly
                  label="Copy HN"
                  className="shrink-0"
                />
              </span>
              <span className="inline-block whitespace-nowrap">
                · อายุ {bundle.patient.age != null ? `${bundle.patient.age} ปี` : "ยังไม่ระบุ"}
              </span>
            </span>
            <span className="mt-1 block">
              {bundle.patient.diagnosis} | Updated {formatDateTime(bundle.patient.lastUpdate)}
            </span>
          </>
        }
        action={
          <div className="flex flex-wrap items-center gap-2 md:justify-end">
            <Link
              href={`/patients/${bundle.patient.id}/summary-note`}
              className="button-accent inline-flex items-center justify-center rounded-full px-4 py-2 text-sm font-semibold"
            >
              Summary Note
            </Link>
            <Link
              href={discharged ? "/discharged" : "/wards"}
              aria-label={discharged ? "Back to discharged" : "Back to ward"}
              title={discharged ? "Back to discharged" : "Back to ward"}
              className="button-secondary inline-flex h-10 w-10 items-center justify-center rounded-full text-[color:var(--color-accent-strong)]"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            {!discharged ? <Link
              href="/handover"
              aria-label="Open handover"
              title="Open handover"
              className="button-secondary inline-flex h-10 w-10 items-center justify-center rounded-full text-[color:var(--color-accent-strong)]"
            >
              <ClipboardList className="h-4 w-4" />
            </Link> : null}
          </div>
        }
      />

      {discharged ? (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          {dischargeConfirmed ? "Discharge confirmed. " : "Discharged · "}{bundle.patient.dischargedAt ? formatDateTime(bundle.patient.dischargedAt) : ""} · Read only
        </p>
      ) : null}

      <PatientUnderlyingNote
        key={`${session.profile.id}:${bundle.patient.id}:${bundle.patient.lifecycle}`}
        ownerId={session.profile.id}
        patientId={bundle.patient.id}
        initial={bundle.patient.underlyingDisease}
        readOnly={!canEditProgress}
      />

      <div className="flex flex-wrap gap-x-4 gap-y-2 border-b clinical-divider pb-3 text-sm" aria-label="Patient safety alerts">
        <span>{bundle.ward?.name} · {labelForPatientStatus(bundle.patient.status)}</span>
        <span>Allergy: {bundle.patient.allergy || "Not recorded"}</span>
        <span>Precaution: {labelForPrecaution(bundle.patient.precaution)}</span>
        <span>Code: {bundle.patient.codeStatus || "Not recorded"}</span>
      </div>
      <div className="grid gap-4 md:gap-5 2xl:grid-cols-[1.45fr_0.95fr]">
        <GlassPanel
          title="Problems"

          compact
          className="order-1 2xl:order-none 2xl:col-start-1 2xl:row-start-1"
          action={
            canEditClinical ? (
              <ProblemCreator
                iconOnly
                compactTrigger
                buttonLabel="Add problem"
                buttonTitle="Add problem"
                className="mt-0"
                buttonClassName="mt-0"
                panelClassName="mt-0 w-full"
                headerClassName="items-start"
                contentClassName="space-y-3"
              >
                <ClinicalSaveForm resource="problems">
                  <input type="hidden" name="patientId" value={bundle.patient.id} />
                  <input type="hidden" name="priority" value="ACTIVE_STABLE" />
                  <input type="hidden" name="diagnosisStatus" value="CONFIRMED" />
                  <Field label="Problem name">
                    <TextInput name="problemName" required placeholder="Diffuse alveolar hemorrhage" />
                  </Field>
                  <Field label="Short note">
                    <TextArea
                      name="shortNote"
                      placeholder={"08:00 first note\nKey update for this problem\nPlan or concern if needed"}
                    />
                  </Field>
                </ClinicalSaveForm>
              </ProblemCreator>
            ) : null
          }
        >
          <ProblemCards
            problems={bundle.problems}
            tasks={bundle.tasks}
            patientId={bundle.patient.id}
            reorderAction={reorderProblemAction}
            saveTaskAction={saveTaskAction}
            updateStatusAction={updateTaskStatusAction}
            profiles={taskProfiles}
            templates={templates}
            defaultTaskOwnerId={defaultTaskOwnerId}
            canEdit={canEditClinical}
            canEditProgress={canEditProgress}
            draftOwnerId={session.profile.id}
          />
        </GlassPanel>

        <GlassPanel
          title="Patient summary"
          compact
          className="order-3 2xl:order-none 2xl:col-start-2 2xl:row-start-1"
        >
            <details><summary className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">Patient details <span aria-hidden="true">⌄</span></summary><SummaryGrid patient={bundle.patient} ward={bundle.ward?.name ?? null} /></details>

            {canManagePatient ? (
              <div className="mt-4 flex items-center gap-2">
                <PatientEditor
                  iconOnly
                  compactTrigger
                  buttonTitle="Edit patient detail"
                  className="mt-0"
                  buttonClassName="mt-0"
                  panelClassName="mt-0 order-last w-full"
                  headerClassName="items-start"
                  contentClassName="space-y-3"
                >
                  <form action={savePatientDetailAction} className="space-y-3">
                    <input type="hidden" name="id" value={bundle.patient.id} />
                    <input type="hidden" name="wardId" value={bundle.patient.wardId} />
                    <input type="hidden" name="updatedAt" value={bundle.patient.lastUpdate} />
                    <div className="grid gap-3 md:grid-cols-2">
                      <Field label="Bed">
                        <TextInput name="bed" defaultValue={bundle.patient.bed} required />
                      </Field>
                      <Field label="HN">
                        <TextInput name="hospitalNumber" defaultValue={bundle.patient.hospitalNumber ?? ""} />
                      </Field>
                      <Field label="AN">
                        <TextInput name="admissionNumber" defaultValue={bundle.patient.admissionNumber ?? ""} />
                      </Field>
                      <Field label="Display name">
                        <TextInput name="displayName" defaultValue={bundle.patient.displayName} required />
                      </Field>
                    </div>
                    <Field label="Diagnosis">
                      <TextInput name="diagnosis" defaultValue={bundle.patient.diagnosis} required />
                    </Field>
                    <div className="grid gap-3 md:grid-cols-3">
                      <Field label="Age">
                        <TextInput
                          name="age"
                          defaultValue={bundle.patient.age != null ? String(bundle.patient.age) : ""}
                        />
                      </Field>
                      <Field label="Sex">
                        <SelectBox name="sex" defaultValue={normalizePatientSexOption(bundle.patient.sex)}>
                          <option value="">Select sex</option>
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                        </SelectBox>
                      </Field>
                    </div>
                    <div className="grid gap-3 md:grid-cols-3">
                      <Field label="Status">
                        <SelectBox name="status" defaultValue={bundle.patient.status}>
                          <option value="stable">Stable</option>
                          <option value="watch">Watch</option>
                          <option value="critical">Critical</option>
                        </SelectBox>
                      </Field>
                      <Field label="Responsible">
                        <SelectBox
                          name="responsibleDoctorId"
                          defaultValue={bundle.patient.responsibleDoctorId ?? ""}
                        >
                          <StaffOptions profiles={profiles} />
                        </SelectBox>
                      </Field>
                      <Field label="Precaution">
                        <SelectBox name="precaution" defaultValue={bundle.patient.precaution}>
                          <option value="none">None</option>
                          <option value="contact">Contact</option>
                          <option value="droplet">Droplet</option>
                          <option value="airborne">Airborne</option>
                        </SelectBox>
                      </Field>
                    </div>
                    <SubmitButton pendingLabel="Updating patient...">Update patient detail</SubmitButton>
                  </form>
                </PatientEditor>

                {bundle.patient.lifecycle === "active" && transferWards.length ? (
                  <PatientTransferEditor
                    className="mt-0"
                    buttonClassName="mt-0"
                    panelClassName="mt-0 order-last w-full"
                    headerClassName="items-start"
                    contentClassName="space-y-3"
                  >
                    <form action={transferPatientAction} className="space-y-3">
                      <input type="hidden" name="patientId" value={bundle.patient.id} />
                      <input type="hidden" name="updatedAt" value={bundle.patient.lastUpdate} />
                      <p className="text-sm text-muted">
                        Move from {bundle.ward?.name ?? "current ward"} · Bed {bundle.patient.bed}
                      </p>
                      <Field label="Destination ward">
                        <SelectBox name="destinationWardId" defaultValue="" required>
                          <option value="" disabled>
                            Select ward
                          </option>
                          {transferWards.map((ward) => (
                              <option key={ward.id} value={ward.id}>
                                {ward.name}
                              </option>
                            ))}
                        </SelectBox>
                      </Field>
                      <Field label="Destination bed">
                        <TextInput name="destinationBed" required placeholder="e.g. 12" />
                      </Field>
                      <SubmitButton pendingLabel="Transferring patient...">Transfer patient</SubmitButton>
                    </form>
                  </PatientTransferEditor>
                ) : null}

                {bundle.patient.lifecycle === "active" && dischargeDraft ? (
                  <DischargeSummaryEditor
                    action={dischargePatientWithSummaryAction}
                    iconOnly
                    compactTrigger
                    buttonTitle="Discharge patient"
                    className="mt-0"
                    buttonClassName=""
                    panelClassName="mt-0 order-last w-full"
                    headerClassName="items-start"
                    contentClassName="space-y-3"
                  >
                    <input type="hidden" name="patientId" value={bundle.patient.id} />
                    <input type="hidden" name="patientUpdatedAt" value={bundle.patient.lastUpdate} />
                    <div className="grid gap-3 md:grid-cols-3">
                      <SnapshotBox label="Admit date" value={formatDateTime(dischargeDraft.admitDate)} />
                      <SnapshotBox
                        label="Discharge date"
                        value={formatDateTime(dischargeDraft.dischargeDate)}
                      />
                      <SnapshotBox label="Length of stay" value={dischargeDraft.lengthOfStay || "-"} />
                    </div>
                    <Field label="Primary diagnosis">
                      <TextInput
                        name="primaryDiagnosis"
                        defaultValue={dischargeDraft.primaryDiagnosis}
                        required
                      />
                    </Field>
                    <Field label="Hospital course">
                      <TextArea name="hospitalCourse" defaultValue={dischargeDraft.hospitalCourse} />
                    </Field>
                    <Field label="Plan">
                      <TextArea name="plan" defaultValue={dischargeDraft.plan} />
                    </Field>
                    <Field label="Home medication">
                      <TextArea name="homeMedication" defaultValue={dischargeDraft.homeMedication} />
                    </Field>
                  </DischargeSummaryEditor>
                ) : null}
              </div>
            ) : null}
        </GlassPanel>

        <GlassPanel
          title="Ward work"

          compact
          className="order-2 2xl:order-none 2xl:col-start-1 2xl:row-start-2"
          action={
            canEditTaskWorkflow ? (
              <TaskCreator
                iconOnly
                compactTrigger
                buttonLabel="Add ward work"
                buttonTitle="Add ward work"
                className="mt-0"
                buttonClassName="mt-0"
                panelClassName="mt-0 w-full"
                headerClassName="items-start"
                contentClassName="space-y-3"
              >
                <ClinicalSaveForm resource="ward-work">
                  <input type="hidden" name="patientId" value={bundle.patient.id} />
                  <Field label="Ward work title">
                    <TextInput
                      name="title"
                      list="task-template-suggestions"
                      placeholder="Type ward work title"
                      required
                    />
                  </Field>
                  <datalist id="task-template-suggestions">
                    {templates.map((template) => (
                      <option key={template.id} value={template.title} />
                    ))}
                  </datalist>
                  <div className="grid gap-3 md:grid-cols-2">
                    <input type="hidden" name="problemId" value="" />
                    <Field label="Owner">
                      <SelectBox name="ownerId" defaultValue={defaultTaskOwnerId}>
                        <StaffOptions profiles={taskProfiles} />
                      </SelectBox>
                    </Field>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <TaskStatusFields />
                    <Field label="Priority">
                      <SelectBox name="priority" defaultValue="normal">
                        <option value="normal">Normal</option>
                        <option value="urgent">Urgent</option>
                        <option value="emergency">Emergency</option>
                      </SelectBox>
                    </Field>
                  </div>
                  <Field label="Note">
                    <TextArea name="note" placeholder="Escalate if resistant organism" />
                  </Field>
                </ClinicalSaveForm>
              </TaskCreator>
            ) : null
          }
        >
          <TaskCards
            tasks={bundle.tasks}
            patient={bundle.patient}
            problems={bundle.problems}
            updateStatusAction={updateTaskStatusAction}
            saveTaskAction={saveTaskAction}
            saveTaskUpdateAction={saveTaskUpdateAction}
            profiles={taskProfiles}
            canEdit={canEditTaskWorkflow}
          />
        </GlassPanel>

        {canEditClinical || discharged ? (
          <GlassPanel
            title="Manual handover note"
            compact
            className="order-4 2xl:order-none 2xl:col-start-2 2xl:row-start-2"
          >
            {discharged ? (
              <div className="space-y-3">
                <SnapshotBox label="Short note" value={bundle.handover?.note || "-"} />
                <SnapshotBox label="Observe instruction" value={bundle.handover?.escalationInstruction || "-"} />
              </div>
            ) : <form action={saveHandoverAction} className="space-y-3">
              <input type="hidden" name="patientId" value={bundle.patient.id} />
              <input type="hidden" name="updatedAt" value={bundle.handover?.updatedAt ?? ""} />
              <Field label="Short note">
                <TextArea
                  name="note"
                  defaultValue={bundle.handover?.note ?? ""}
                  placeholder="High risk for respiratory deterioration overnight."
                />
              </Field>
              <Field label="Observe instruction">
                <TextArea
                  name="escalationInstruction"
                  defaultValue={bundle.handover?.escalationInstruction ?? ""}
                  placeholder="Call IM resident if sat < 92% despite 5L O2"
                />
              </Field>
              <SubmitButton>Save handover</SubmitButton>
            </form>}
          </GlassPanel>
        ) : null}
      </div>

      {discharged ? (
        <GlassPanel title="Discharge summary" compact action={dischargeSummary ? (
          <a href={`/api/discharge-summaries/${dischargeSummary.summary.id}`} className="button-secondary inline-flex items-center rounded-full px-4 py-2 text-sm font-semibold">Export Word</a>
        ) : null}>
          {dischargeSummary ? (
            <div className="grid gap-3 md:grid-cols-2">
              <SnapshotBox label="Admit date" value={formatDateTime(dischargeSummary.summary.admitDate)} />
              <SnapshotBox label="Discharge date" value={formatDateTime(dischargeSummary.summary.dischargeDate)} />
              <SnapshotBox label="Length of stay" value={dischargeSummary.summary.lengthOfStay || "-"} />
              <SnapshotBox label="Primary diagnosis" value={dischargeSummary.summary.primaryDiagnosis || "-"} />
              <SnapshotBox label="Hospital course" value={dischargeSummary.summary.hospitalCourse || "-"} />
              <SnapshotBox label="Plan" value={dischargeSummary.summary.plan || "-"} />
              <SnapshotBox label="Home medication" value={dischargeSummary.summary.homeMedication || "-"} />
            </div>
          ) : <EmptyState title="No discharge summary yet" />}
        </GlassPanel>
      ) : null}

      <GlassPanel title="Activity timeline" compact>
        <Timeline items={bundle.activity} />
      </GlassPanel>
    </div>
  );
}

function SnapshotBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="panel-subtle rounded-[16px] p-3">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{label}</p>
      <p className="mt-1.5 whitespace-pre-wrap break-words text-sm font-semibold text-foreground">{value}</p>
    </div>
  );
}
