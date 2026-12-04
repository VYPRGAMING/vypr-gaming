"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
type HolidayConfig={enabled:boolean;effect:"christmas"|"new_year"};
const defaults:HolidayConfig={enabled:false,effect:"christmas"};
export default function HolidayTheme(){
 const [config,setConfig]=useState<HolidayConfig>(defaults);
 useEffect(()=>{
  const supabase=createClient();let alive=true;let previewTimer:ReturnType<typeof setTimeout>|null=null;
  const apply=(value:any)=>{const next:HolidayConfig={enabled:Boolean(value?.enabled),effect:value?.effect==="new_year"?"new_year":"christmas"};setConfig(next);document.body.classList.toggle("holiday-theme",next.enabled);document.body.dataset.holidayEffect=next.enabled?next.effect:"";};
  async function loadTheme(){const {data:auth}=await supabase.auth.getUser();if(!alive)return;if(!auth.user){apply(defaults);return;}const {data}=await supabase.from("vypr_platform_settings").select("setting_value").eq("setting_key","holiday_theme").maybeSingle();if(alive)apply(data?.setting_value||defaults);}
  loadTheme();
  const {data:authListener}=supabase.auth.onAuthStateChange((_event,session)=>{if(session?.user)loadTheme();else apply(defaults);});
  const channel=supabase.channel("vypr-holiday-theme").on("postgres_changes",{event:"UPDATE",schema:"public",table:"vypr_platform_settings",filter:"setting_key=eq.holiday_theme"},payload=>{if(previewTimer){clearTimeout(previewTimer);previewTimer=null;}apply(payload.new?.setting_value);}).subscribe();
  const preview=(event:Event)=>{const detail=(event as CustomEvent<HolidayConfig & {preview?:boolean}>).detail;if(!detail)return;if(previewTimer){clearTimeout(previewTimer);previewTimer=null;}apply(detail);if(detail.preview)previewTimer=setTimeout(()=>{previewTimer=null;loadTheme();},8000);};
  window.addEventListener("vypr-holiday-preview",preview);
  return()=>{alive=false;if(previewTimer)clearTimeout(previewTimer);authListener.subscription.unsubscribe();supabase.removeChannel(channel);window.removeEventListener("vypr-holiday-preview",preview);document.body.classList.remove("holiday-theme");delete document.body.dataset.holidayEffect;};
 },[]);
 if(!config.enabled)return null;
 if(config.effect==="new_year")return <div className="holiday-overlay holiday-new-year" aria-hidden="true"><div className="firework-burst burst-one"/><div className="firework-burst burst-two"/><div className="firework-burst burst-three"/><div className="new-year-message"><span>VYPR GAMING PRESENTS</span><strong>HAPPY NEW YEAR</strong><i>MAKE YOUR NEXT MOVE LEGENDARY</i></div></div>;
 return <div className="holiday-overlay holiday-christmas" aria-hidden="true">{Array.from({length:46},(_,i)=><span key={i} className="snowflake" style={{left:((i*37)%100)+"%",animationDelay:((i*.73)%13)+"s",animationDuration:(9+(i%9)*1.7)+"s",fontSize:(7+(i%5)*3)+"px",opacity:.38+(i%6)*.1}}>❄</span>)}</div>;
}
