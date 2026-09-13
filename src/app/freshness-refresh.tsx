"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
// Re-evaluate freshness even when no telemetry arrives. No synthetic live badge.
export function FreshnessRefresh(){const router=useRouter();useEffect(()=>{const refresh=()=>{if(document.visibilityState==='visible')router.refresh();};const timer=setInterval(refresh,30000);document.addEventListener('visibilitychange',refresh);return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh);};},[router]);return null;}
