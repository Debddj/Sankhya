import { Suspense } from "react";
import { SyllabusExplorer } from "@/components/syllabus/syllabus-explorer";

export const metadata = { title: "Syllabus map" };

export default function SyllabusPage() {
  return (
    <Suspense fallback={<div className="shimmer h-96" />}>
      <SyllabusExplorer />
    </Suspense>
  );
}
