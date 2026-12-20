import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
type Variant="primary"|"secondary"|"ghost"|"outline"|"danger";
export const Button=forwardRef<HTMLButtonElement,ButtonHTMLAttributes<HTMLButtonElement>&{variant?:Variant;size?:"sm"|"default"|"icon"}>(
 ({className,variant="primary",size="default",type="button",...props},ref)=><button ref={ref} type={type} className={cn("button",`button-${variant}`,`button-${size}`,className)} {...props}/>);
Button.displayName="Button";
