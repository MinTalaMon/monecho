import {NextResponse,type NextRequest} from "next/server";
import {contentPolicy} from "./lib/site";

export function proxy(request:NextRequest){
  const nonce=Buffer.from(crypto.randomUUID()).toString("base64");
  const policy=contentPolicy(nonce,process.env.NODE_ENV==="development");
  const headers=new Headers(request.headers);
  headers.set("x-nonce",nonce);
  headers.set("Content-Security-Policy",policy);
  const response=NextResponse.next({request:{headers}});
  response.headers.set("Content-Security-Policy",policy);
  if(/^\/(admin|studio|library|notifications|settings|profile|become-creator|login|register|forgot-password|reset-password|verify-email|search)(\/|$)/.test(request.nextUrl.pathname))
    response.headers.set("X-Robots-Tag","noindex, nofollow");
  return response;
}
export const config={matcher:["/((?!api/|_next/|fonts/|art/|icon.png|sitemap.xml|robots.txt).*)"]};
