"use server";

import { requireAppSession } from "@/lib/auth";
import { getPatientActivityItems, getPatientDischargeEditorData } from "@/lib/wardflow";

export async function loadPatientActivityAction(patientId: string) {
  const session = await requireAppSession();
  return getPatientActivityItems(session, patientId);
}

export async function loadPatientDischargeDraftAction(patientId: string) {
  const session = await requireAppSession();
  return getPatientDischargeEditorData(session, patientId);
}
