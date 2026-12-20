import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";
export function Card({className,...props}:HTMLAttributes<HTMLDivElement>){return <div className={cn("panel",className)} {...props}/>}
export function Eyebrow({className,...props}:HTMLAttributes<HTMLParagraphElement>){return <p className={cn("eyebrow",className)} {...props}/>}
