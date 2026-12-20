import { Suspense } from "react";
import { ConceptAtelier } from "@/components/atelier/concept-atelier";

export const metadata = { title: "Concept Atelier" };

export default function AtelierPage() {
  return (
    <Suspense fallback={<div className="shimmer h-96" />}>
      <ConceptAtelier />
    </Suspense>
  );
}
