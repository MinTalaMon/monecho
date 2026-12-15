"use client";

import { Bar,BarChart,CartesianGrid,Line,LineChart,ResponsiveContainer,Tooltip,XAxis,YAxis } from "recharts";

type Datum={label:string;value:number};
type Props={title:string;data:Datum[];mode?:"hours"|"top"|"retention";empty?:boolean};

export function Chart({title,data,mode,empty}:Props) {
  const horizontal=mode==="top";
  const unit=mode==="retention"?"%":mode==="hours"?" h":"";
  const short=(label:string)=>horizontal ? (label.length>14?label.slice(0,13)+"…":label) :
    mode==="retention"?label:data[0]?.label.slice(0,4)!==data.at(-1)?.label.slice(0,4)?label:label.slice(5);
  const format=(value:number)=>Number(value.toFixed(mode==="hours"?4:1))+unit;
  const elements=<>
    <CartesianGrid stroke="var(--border)" vertical={horizontal} horizontal={!horizontal} strokeDasharray="3 4"/>
    {horizontal?<XAxis type="number" allowDecimals={false} tickCount={Math.min(5,Math.max(1,...data.map(d=>d.value))+1)}/>:<XAxis dataKey="label" minTickGap={18} tickFormatter={short}/>}
    {horizontal?<YAxis type="category" dataKey="label" width={110} tickFormatter={short}/>:
      <YAxis width={46} tickCount={mode?5:Math.min(5,Math.max(1,...data.map(d=>Math.abs(d.value)))+1)} allowDecimals={mode==="hours"} domain={mode==="retention"?[0,100]:["auto","auto"]}
        tickFormatter={mode==="retention"?format:undefined}/>}
    <Tooltip cursor={{fill:"var(--muted)"}} contentStyle={{background:"var(--card)",border:"1px solid var(--border)",borderRadius:10,maxWidth:230}}
      formatter={n=>[format(Number(n)),title]}/>
  </>;
  return <figure className="analytics-panel">
    <figcaption>{title}</figcaption>
    {empty?<p className="muted py-6">No activity in this period.</p>:<>
      <div role="group" aria-label={title} className="analytics-plot">
        <ResponsiveContainer width="100%" height="100%" minWidth={1}>
          {horizontal || mode==="hours"?
            <BarChart data={data} layout={horizontal?"vertical":"horizontal"} accessibilityLayer>
              {elements}<Bar isAnimationActive={false} dataKey="value" fill="var(--ring)" maxBarSize={20} radius={4}/>
            </BarChart>:
            <LineChart data={data} accessibilityLayer>
              {elements}<Line isAnimationActive={false} type="linear" dataKey="value" stroke="var(--ring)" strokeWidth={2.5}
                dot={data.length<16?{r:3}:false} activeDot={{r:5}}/>
            </LineChart>}
        </ResponsiveContainer>
      </div>
      <details><summary>View values</summary>
        <dl>{data.map(({label,value},i)=><div key={i} className="flex gap-3 justify-between py-1">
          <dt>{label}</dt><dd>{format(value)}</dd></div>)}</dl>
      </details>
    </>}
  </figure>;
}
