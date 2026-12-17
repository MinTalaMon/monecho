import type {MetadataRoute} from "next";
import {siteOrigin} from "@/lib/site";

export const dynamic="force-dynamic";
export default function robots():MetadataRoute.Robots{
  const origin=siteOrigin();
  return {rules:{userAgent:"*",allow:["/","/api/artwork/","/api/episodes/*/artwork"],disallow:[
    "/api/","/admin","/studio","/library","/profile","/notifications","/settings","/become-creator",
    "/register","/login","/reset-password","/forgot-password","/verify-email","/search"]},sitemap:origin+"/sitemap.xml"};
}
