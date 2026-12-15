export const reasons = ["Spam","Harassment or bullying","Hate speech","Copyright infringement","Explicit or inappropriate content","Misleading information","Content outside platform guidelines","Other"] as const;
export const commentLimit = Math.min(2000,Math.max(1,Math.trunc(Number(process.env.NEXT_PUBLIC_COMMENT_LIMIT)||2000)));
export const pollSeconds = Math.min(3600,Math.max(30,Number(process.env.NEXT_PUBLIC_NOTIFICATION_SECONDS)||60));
export type Engagement = {id:string; count:number; active:boolean; saved?:boolean};
export type ReportTarget = "comment"|"podcast"|"episode"|"creator";
export type Notice = {id:string; type:string; actor:string; title:string; href:string; read:boolean; date:string};
