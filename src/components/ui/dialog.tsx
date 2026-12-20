"use client";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
export function Dialog({open,onOpenChange,children}:{open:boolean;onOpenChange:(open:boolean)=>void;children:ReactNode}){return <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>{children}</DialogPrimitive.Root>}
export function DialogContent({title,description,children,className=""}:{title:string;description?:string;children:ReactNode;className?:string}){return <DialogPrimitive.Portal><DialogPrimitive.Overlay className="dialog-overlay"/><DialogPrimitive.Content className={`dialog-content ${className}`}><div className="flex items-start justify-between gap-4"><div><DialogPrimitive.Title className="font-serif text-2xl">{title}</DialogPrimitive.Title>{description&&<DialogPrimitive.Description className="mt-1 text-sm text-muted">{description}</DialogPrimitive.Description>}</div><DialogPrimitive.Close className="icon-button" aria-label="Close dialog"><X size={18}/></DialogPrimitive.Close></div>{children}</DialogPrimitive.Content></DialogPrimitive.Portal>}
