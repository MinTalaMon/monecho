import {InputError} from "./input-error";

// Enforce the actual byte limit even when a client supplies no Content-Length.
export async function jsonBody(req:Request, maximum=8192):Promise<unknown> {
  const type=req.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if(type!=="application/json") throw new InputError("Expected JSON.",415);
  if(!req.body) throw new InputError("Missing request.");
  const chunks:Uint8Array[]=[];
  let size=0;
  try {
    const reader=req.body.getReader();
    while(true) {
      const {value,done}=await reader.read();
      if(done) break;
      size+=value.byteLength;
      if(size>maximum) {
        void reader.cancel().catch(()=>{ /* A disconnected client can already be gone. */ });
        throw new InputError("Request too large.",413);
      }
      chunks.push(value);
    }
  } catch(error) {
    if(req.signal.aborted || (error instanceof Error && (error.name==="AbortError" ||
      ("code" in error && error.code==="ECONNRESET")))) throw new InputError("Request interrupted.");
    throw error;
  }
  try {return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks)));}
  catch {throw new InputError("Invalid JSON.");}
}
