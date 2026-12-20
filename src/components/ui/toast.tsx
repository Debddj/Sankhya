"use client";
import { useEffect,useState } from "react";
import { CheckCircle2 } from "lucide-react";
export function toast(message:string){window.dispatchEvent(new CustomEvent("sankhya-toast",{detail:message}))}
export function Toaster(){const [message,setMessage]=useState("");useEffect(()=>{let timer:ReturnType<typeof setTimeout>;const handler=(event:Event)=>{setMessage((event as CustomEvent<string>).detail);clearTimeout(timer);timer=setTimeout(()=>setMessage(""),3500)};window.addEventListener("sankhya-toast",handler);return()=>{window.removeEventListener("sankhya-toast",handler);clearTimeout(timer)}},[]);return message?<div role="status" className="toast"><CheckCircle2 size={16}/>{message}</div>:null}
