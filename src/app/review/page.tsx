import { Suspense } from "react";
import { ReviewHub } from "@/components/review/review-hub";

export const metadata = { title: "Memory · Review" };

export default function ReviewPage() {
  return (
    <Suspense fallback={<div className="shimmer h-96" />}>
      <ReviewHub />
    </Suspense>
  );
}
