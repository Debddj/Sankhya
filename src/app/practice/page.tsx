import { Suspense } from "react";
import { PracticeArena } from "@/components/practice/practice-arena";

export const metadata = { title: "Practice Arena" };

export default function PracticePage() {
  return (
    <Suspense fallback={<div className="shimmer h-96" />}>
      <PracticeArena />
    </Suspense>
  );
}
