import { PatientRecord } from "@/components/patient-record";

export default function PatientPage({ params }: { params: Promise<{ patientId: string }> }) {
  return <PatientRecord params={params} />;
}
