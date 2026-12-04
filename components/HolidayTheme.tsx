"use client";
import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
export default function HolidayTheme(){
 useEffect(()=>{
  const supabase=createClient();let alive=true;
  async function loadTheme(){
   const {data:auth}=await supabase.auth.getUser();
   if(!alive)return;
   if(!auth.user){document.body.classList.remove("holiday-theme");return;}
   const {data}=await supabase.from("vypr_platform_settings").select("setting_value").eq("setting_key","holiday_theme").maybeSingle();
   if(!alive)return;
   document.body.classList.toggle("holiday-theme",Boolean((data?.setting_value as any)?.enabled));
  }
  loadTheme();
  const {data:authListener}=supabase.auth.onAuthStateChange((_event,session)=>{if(session?.user)loadTheme();else document.body.classList.remove("holiday-theme");});
  const channel=supabase.channel("vypr-holiday-theme").on("postgres_changes",{event:"UPDATE",schema:"public",table:"vypr_platform_settings",filter:"setting_key=eq.holiday_theme"},payload=>{
   document.body.classList.toggle("holiday-theme",Boolean((payload.new as any)?.setting_value?.enabled));
  }).subscribe();
  return()=>{alive=false;authListener.subscription.unsubscribe();supabase.removeChannel(channel);document.body.classList.remove("holiday-theme");};
 },[]);
 return null;
}
