import { PatientRecord } from "@/components/patient-record";

export default function DischargedPatientPage({ params, searchParams }: {
  params: Promise<{ patientId: string }>;
  searchParams: Promise<{ discharge?: string }>;
}) {
  return <PatientRecord params={params} searchParams={searchParams} archived />;
}
