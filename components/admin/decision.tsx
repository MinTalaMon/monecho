"use client";
import {useRouter} from "next/navigation";
import {useState,useRef,useId,type ReactNode,type FormEvent} from "react";
import type {Command} from "@/lib/admin/schema";

type Props={action:Command["action"];label:string;subject:string;id?:string;version?:string;report?:string;reportVersion?:string;children?:ReactNode};
export function Decision({label,subject,children,...payload}:Props){
  const dialog=useRef<HTMLDialogElement>(null),router=useRouter(),heading=useId();
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=event.currentTarget;
    const fields=new FormData(form);
    if(!fields.get("assignee")) fields.delete("assignee");
    setBusy(true);setError("");
    try {
      const result=await fetch("/api/admin",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...Object.fromEntries(fields),...payload,confirmed:true})});
      if(!result.ok){setError((await result.json()).error);return;}
      dialog.current?.close();form.reset();document.dispatchEvent(new Event("admin-saved"));
      if(payload.action==="createCategory") router.push("/admin/categories?created=yes");
      router.refresh();
    } catch {setError("Unable to confirm the result. Refresh and check before retrying.");}
    finally {setBusy(false);}
  }
  return <div>
    <button className="pill outline-button" data-action={payload.action} onClick={()=>{setError("");dialog.current?.showModal();}}>{label}</button>

    <dialog ref={dialog} aria-labelledby={heading} onCancel={e=>{if(busy)e.preventDefault();}}>
      <form method="post" className="studio-form" data-action={payload.action} onSubmit={submit}>
        <h2 id={heading}>{label}</h2><p>{subject}</p>{children}
        <label>Reason for audit log<textarea name="reason" required minLength={3} maxLength={500}/></label>
        <small>Keep names, private notes, credentials and links out of the log. Decisions are permanent records.</small>
        {error && <p role="alert">{error}</p>}
        <div className="actions"><button className="pill primary" disabled={busy}>{busy?"Saving…":"Confirm"}</button>
        <button className="pill outline-button" disabled={busy} type="button" onClick={()=>dialog.current?.close()}>Cancel</button></div>
      </form>
    </dialog>
  </div>;
}
