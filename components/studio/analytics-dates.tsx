"use client";

import { useState } from "react";
import type { Filter, Period } from "@/lib/analytics/filters";
import { ranges } from "@/lib/form-options";

export function DateFields({dates,range}:{dates:Period;range:Filter["range"]}) {
  const [custom,setCustom]=useState(range==="custom");
  return <>
    <label>Period<select name="range" defaultValue={range} onChange={e=>setCustom(e.target.value==="custom")}>
      {(["today","7","30","90","all","custom"] as const).map(key=><option key={key} value={key}>{ranges[key]}</option>)}
    </select></label>
    {custom && <>
      <label>From<input type="date" name="from" required defaultValue={dates.from}/></label>
      <label>Through<input type="date" name="to" required defaultValue={dates.to}/></label>
    </>}
  </>;
}
