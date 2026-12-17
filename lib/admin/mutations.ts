import type {PoolClient} from "pg";
import {transaction} from "../db";
import {InputError} from "../input-error";
import type {Actor,Command} from "./schema";

type Target="user"|"creator"|"podcast"|"episode"|"comment"|"report"|"category"|"settings";
type Change={type:Target;id:string;before:string;after:string;recipient?:string;message?:string;report?:string;decision?:boolean};
const conflict=():never=>{throw new InputError("Item changed or unavailable. Refresh before deciding.",409);};
const denied=():never=>{throw new InputError("Action not permitted.",403);};

export async function verifyAdmin(db:PoolClient,actor:Actor,recent:boolean) {
  const result=await db.query(`SELECT s."createdAt">now()-interval '30 minutes' AS fresh
    FROM "user" u JOIN "session" s ON s."userId"=u.id
    WHERE u.id=$1 AND s.id=$2 AND s."expiresAt">now() AND u.role='admin'
    AND u."emailVerified" AND NOT u.suspended FOR SHARE OF u,s`,[actor.id,actor.sessionId]);
  if(!result.rowCount) denied();
  if(recent && !result.rows[0].fresh) throw new InputError("Sign out and sign in again before this action.",403);
}

async function account(db:PoolClient,actor:Actor,d:Extract<Command,{action:"role"|"suspendAccount"|"restoreAccount"|"warn"}>):Promise<Change> {
  if(actor.id===d.id) denied();
  const result=await db.query(`SELECT role,suspended,"emailVerified" AS verified,
    EXISTS(SELECT 1 FROM creators WHERE user_id=$1) AS creator FROM "user" WHERE id=$1 AND xmin::text=$2 FOR UPDATE`,[d.id,d.version]);
  const u=result.rows[0] ?? conflict();
  const before=u.suspended?"suspended":"active";
  const common={id:d.id,type:"user" as const,recipient:d.id,decision:true};
  if(d.action==="warn") {
    await db.query('UPDATE "user" SET "updatedAt"=now() WHERE id=$1',[d.id]);
    return {...common,before,after:before,message:"A moderator issued a warning. Please review your activity and follow community guidelines."};
  }
  const role=d.action==="role"?d.role:u.role;
  const suspended=d.action==="role"?u.suspended:d.action==="suspendAccount";
  if(d.action==="role" && (!u.verified || suspended || (role==="creator" && !u.creator))) denied();
  if(role===u.role && suspended===u.suspended) conflict();
  if(u.role==="admin" && !u.suspended && (suspended || role!=="admin") &&
    !(await db.query(`SELECT 1 FROM "user" WHERE id<>$1 AND role='admin' AND "emailVerified" AND NOT suspended LIMIT 1`,[d.id])).rowCount) denied();
  await db.query(`UPDATE "user" SET role=$2,suspended=$3,"updatedAt"=now() WHERE id=$1`,[d.id,role,suspended]);
  await db.query('DELETE FROM "session" WHERE "userId"=$1',[d.id]);
  if(u.role==="admin" && (suspended || role!=="admin"))
    await db.query(`UPDATE reports SET assigned_to=NULL,status='pending',updated_at=now() WHERE assigned_to=$1 AND status='under_review'`,[d.id]);
  if(d.action==="role") return {...common,before:u.role,after:role,message:"Your account role was changed to "+role+"."};
  return {...common,before,after:suspended?"suspended":"active",message:suspended?"Your account was suspended.":"Your account was restored."};
}

async function review(db:PoolClient,actor:Actor,d:Extract<Command,{action:"assign"|"resolve"|"dismiss"|"note"}>):Promise<Change> {
  const row=(await db.query(`SELECT status,assigned_to,reporter_id FROM reports WHERE id=$1 AND xmin::text=$2
    AND status IN ('pending','under_review') FOR UPDATE`,[d.id,d.version])).rows[0] ?? conflict();
  const common={id:d.id,type:"report" as const,before:row.status,report:d.id};
  if(d.action==="assign") {
    const assignee=d.assignee ?? actor.id;
    if(row.assigned_to===assignee) conflict();
    if(!(await db.query(`SELECT id FROM "user" WHERE id=$1 AND role='admin' AND "emailVerified" AND NOT suspended FOR SHARE`,[assignee])).rowCount) denied();
    await db.query(`UPDATE reports SET assigned_to=$2,status='under_review',updated_at=now() WHERE id=$1`,[d.id,assignee]);
    return {...common,before:row.assigned_to??"unassigned",after:assignee};
  }
  if(row.status!=="under_review" || row.assigned_to!==actor.id) denied();
  if(d.action==="note") {
    await db.query("INSERT INTO report_notes(actor_id,report_id,body) VALUES($1,$2,$3)",[actor.id,d.id,d.note]);
    await db.query("UPDATE reports SET updated_at=now() WHERE id=$1",[d.id]);
    return {...common,after:row.status};
  }
  const status=d.action==="resolve"?"resolved":"dismissed";
  await db.query("UPDATE reports SET status=$2,resolved_at=now(),updated_at=now() WHERE id=$1",[d.id,status]);
  return {...common,after:status,decision:true,recipient:row.reporter_id,message:"Your report was reviewed and "+status+"."};
}

async function change(db:PoolClient,actor:Actor,d:Command):Promise<Change> {
  switch(d.action) {
    case "warn":case "role":case "suspendAccount":case "restoreAccount": return account(db,actor,d);
    case "assign":case "note":case "resolve":case "dismiss":return review(db,actor,d);
    case "restrictCreator":case "suspendCreator":case "restoreCreator": {
      const c=(await db.query("SELECT publishing,user_id FROM creators WHERE id=$1 AND xmin::text=$2 FOR UPDATE",[d.id,d.version])).rows[0]??conflict();
      const after=d.action==="restoreCreator"?"active":d.action==="suspendCreator"?"suspended":"restricted";
      if(c.publishing===after || (c.publishing==="suspended" && after==="restricted")) conflict();
      await db.query("UPDATE creators SET publishing=$2 WHERE id=$1",[d.id,after]);
      return {type:"creator",id:d.id,before:c.publishing,after,decision:true,recipient:c.user_id,
        message:"Your creator publishing privileges are now "+after+"."};
    }
    case "restrictPodcast":case "restorePodcast":case "restrictEpisode":case "restoreEpisode": {
      const episode=d.action.endsWith("Episode");
      const type=episode?"episode":"podcast";
      const row=(await db.query(`SELECT t.moderation,c.user_id FROM ${episode?"episodes t JOIN podcasts p ON p.id=t.podcast_id":"podcasts t"}
        JOIN creators c ON c.id=${episode?"p":"t"}.creator_id WHERE t.id=$1 AND t.xmin::text=$2 FOR UPDATE OF t`,[d.id,d.version])).rows[0]??conflict();
      const after=d.action.startsWith("restrict")?"restricted":"allowed";
      if(row.moderation===after) conflict();
      await db.query(`UPDATE ${episode?"episodes":"podcasts"} SET moderation=$2
        ${!episode && after==="restricted"?",is_featured=false,featured_at=NULL,featured_order=NULL":""} WHERE id=$1`,[d.id,after]);
      return {type,id:d.id,before:row.moderation,after,decision:true,recipient:row.user_id,
        message:"Your "+type+" was "+(after==="allowed"?"cleared for publication":"restricted")+". Check Creator Studio."};
    }
    case "hideComment":case "restoreComment": {
      const c=(await db.query("SELECT status,user_id,prior_hider FROM comments WHERE id=$1 AND xmin::text=$2 FOR UPDATE",[d.id,d.version])).rows[0]??conflict();
      const hide=d.action==="hideComment";
      if(hide?!["visible","hidden"].includes(c.status):c.status!=="removed") conflict();
      const after=hide?"removed":c.prior_hider?"hidden":"visible";
      await db.query(`UPDATE comments SET status=$2,prior_hider=hidden_by,hidden_by=prior_hider,updated_at=now() WHERE id=$1`,[d.id,after]);
      return {type:"comment",id:d.id,before:c.status,after,decision:true,recipient:c.user_id,
        message:hide?"A moderator removed your comment.":"A moderator lifted a restriction on your comment."};
    }
    case "feature":case "unfeature": {
      const f=(await db.query(`SELECT featured_order FROM podcasts WHERE id=$1 AND xmin::text=$2
        AND ($3 OR id IN (SELECT id FROM public_podcasts)) FOR UPDATE`,[d.id,d.version,d.action==="unfeature"])).rows[0]??conflict();
      const order=d.action==="feature"?d.order:null;
      if(f.featured_order===order) conflict();
      await db.query(`UPDATE podcasts SET is_featured=$2,featured_at=CASE WHEN $2 THEN now() END,featured_order=$3 WHERE id=$1`,
        [d.id,order!==null,order]);
      return {type:"podcast",id:d.id,before:String(f.featured_order??"off"),after:String(order??"off")};
    }
    case "createCategory":case "editCategory": {
      const values=[d.name,d.slug,d.description,d.order];
      const previous=d.action==="editCategory"?(await db.query("SELECT slug,display_order FROM categories WHERE id=$1 AND xmin::text=$2 FOR UPDATE",[d.id,d.version])).rows[0]??conflict():null;
      const result=d.action==="createCategory"?
        await db.query("INSERT INTO categories(name,slug,description,display_order) VALUES($1,$2,$3,$4) RETURNING id",values):
        await db.query("UPDATE categories SET name=$1,slug=$2,description=$3,display_order=$4,updated_at=now() WHERE id=$5 RETURNING id",[...values,d.id]);
      return {type:"category",id:result.rows[0].id,before:previous?previous.slug+" / "+previous.display_order:"new",after:d.slug+" / "+d.order};
    }
    case "activateCategory":case "archiveCategory": {
      const active=d.action==="activateCategory";
      if(!(await db.query("UPDATE categories SET is_active=$3,updated_at=now() WHERE id=$1 AND xmin::text=$2 AND is_active<>$3",[d.id,d.version,active])).rowCount) conflict();
      return {type:"category",id:d.id,before:String(!active),after:String(active)};
    }
    case "openOnboarding":case "closeOnboarding": {
      const open=d.action==="openOnboarding";
      if(d.id!=="onboarding" || !(await db.query("UPDATE platform_settings SET creator_onboarding=$1 WHERE xmin::text=$2 AND creator_onboarding<>$1",[open,d.version])).rowCount) conflict();
      return {type:"settings",id:d.id,before:String(!open),after:String(open)};
    }
  }
}

export function administer(actor:Actor,data:Command) {
  return transaction(async db=>{
    // Serialize rare operator writes, including last-admin checks and assignment transfers.
    await db.query("SELECT pg_advisory_xact_lock(hashtext('monecho:administrators'))");
    await verifyAdmin(db,actor,true);
    const related="report" in data?data.report:undefined;
    if(related && "reportVersion" in data && data.reportVersion) {
      const report=(await db.query(`SELECT r.target_type,coalesce(r.podcast_id,r.episode_id,r.creator_id,r.comment_id) AS target,
        coalesce(m.user_id,c.user_id) AS owner FROM reports r LEFT JOIN comments m ON m.id=r.comment_id
        LEFT JOIN episodes e ON e.id=r.episode_id LEFT JOIN podcasts p ON p.id=coalesce(e.podcast_id,r.podcast_id)
        LEFT JOIN creators c ON c.id=coalesce(r.creator_id,p.creator_id)
        WHERE r.id=$1 AND r.xmin::text=$2 AND r.status='under_review' AND r.assigned_to=$3 FOR UPDATE OF r`,
        [related,data.reportVersion,actor.id])).rows[0]??conflict();
      const accountAction=["warn","suspendAccount","restoreAccount"].includes(data.action);
      if((accountAction?report.owner:report.target)!==data.id ||
        (!accountAction && !data.action.toLowerCase().endsWith(report.target_type))) denied();
    } else if(related || ("reportVersion" in data && data.reportVersion)) denied();
    const item=await change(db,actor,data);
    const request=crypto.randomUUID();
    let decision:string|undefined;
    if(item.decision) {
      const ref=(type:Target)=>item.type===type?item.id:null;
      decision=(await db.query(`INSERT INTO moderation_actions(administrator_id,report_id,target_type,user_id,
        creator_id,podcast_id,episode_id,comment_id,action,reason,previous_status,new_status)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
        [actor.id,item.report??related,item.type,ref("user"),ref("creator"),ref("podcast"),ref("episode"),ref("comment"),
          data.action,data.reason,item.before,item.after])).rows[0].id;
      if(item.recipient && item.recipient!==actor.id && item.message)
        await db.query("INSERT INTO moderation_notices(action_id,recipient_id,message) VALUES($1,$2,$3)",[decision,item.recipient,item.message]);
    }
    await db.query(`INSERT INTO audit_logs(actor_id,request_id,moderation_id,action,entity_type,entity_id,previous_values,new_values,reason)
      VALUES($1,$2,$3,$4,$5,$6,jsonb_build_object('state',$7::text),jsonb_build_object('state',$8::text),$9)`,
      [actor.id,request,decision,data.action,item.type,item.id,item.before,item.after,data.reason]);
    return {id:item.id};
  });
}
