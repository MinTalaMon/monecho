import Link from "next/link";
import {notFound} from "next/navigation";

type Draft={title:string;sections:[string,string][]};
const drafts:Record<string,Draft>={
  privacy:{title:"Privacy",sections:[
    ["Accounts and activity","We use your email, password credential, verification and session records to run your account. Your username, display name and avatar can appear with comments. Published shows and creator profiles are public. Reports and review notes are restricted to administrators. Avoid identifying people who have not agreed to be named."],
    ["Listening and storage","Signed-in listening progress and history are private to your account. Follows, likes and saves contribute to counts. Playlists are private. Your browser can remember recent searches, queue IDs, playback preferences, guest progress and a theme cookie. On a shared device, log out and clear local site data. An external avatar host may receive your network address when loading an image."],
    ["Analytics choices","Signed-in playback can generate measured listening events and aggregate creator reports. Guests can listen without analytics. The guest option in the expanded player stores a random browser ID only after opt-in. The server uses a keyed digest. Turning it off stops future collection and forgets that ID. It does not erase earlier measurements. We do not ask for ethnic identity, political views, location or demographic profiles."],
    ["Retention and service providers","The application uses PostgreSQL, private object storage for artwork and audio, and an email provider for account messages. Session and verification records have expiry times. Removing listening history does not erase separate analytics. Account, publication, moderation and analytics records may persist until reviewed or removed. Retention periods, processing locations, provider agreements and contact channels require review before launch."],
    ["Your choices","Edit your profile from Profile, remove items from your library or clear history. To request access, correction or account deletion, follow Contact. Deletion requires identity verification and review of related content, moderation evidence and backup copies. There is no automatic deletion button."]
  ]},
  terms:{title:"Terms of use",sections:[
    ["Using MonEcho","Use an email you control, keep sign-in links private and follow the community guidelines. Do not impersonate others, collect listener information, interfere with the service or redistribute another creator’s work without permission."],
    ["Publishing rights","You retain ownership of your original work. Publish only podcasts and artwork you have permission to share. Obtain informed consent from guests and permission for extracts, music, translations and recordings. Publishing authorizes MonEcho to store, process, display and stream the work to provide this service."],
    ["Visibility and decisions","You can unpublish or archive your work. Administrators may review reported material, including private audio when necessary, restrict access or suspend accounts. Previously granted links can remain valid for up to five minutes. Downloads, buffered audio and copies held by others may persist. See Contact for appeals and removal requests."]
  ]},
  "community-guidelines":{title:"Community guidelines",sections:[
    ["Protect each other","Respect Mon language varieties and different viewpoints. Do not threaten, harass, incite hatred, publish abuse, spam or mislead people about your identity. Discuss ideas without targeting individuals."],
    ["Consider risks before recording","A voice or place name can identify someone. In Myanmar and elsewhere, ask permission before sharing names, affiliations, precise locations, travel plans or sensitive experiences. Remove details that could put a speaker or family at risk. Use a public name that feels safe."],
    ["Report concerns","Sign in and choose Report on a podcast, episode, creator or comment. Choose the closest reason and include only necessary context. A report prompts review. Administrators can warn, restrict, restore or take no action. Reporters and affected users receive private updates where appropriate. See Contact to appeal."]
  ]},
  copyright:{title:"Copyright",sections:[
    ["Before publishing","Keep a record of permissions for the recording, script, translation, cover and any included audio. Credit alone does not establish permission. Respect cultural and community expectations around oral histories."],
    ["Complaints","For a published item, use Report and select Copyright infringement. Identify the original work, the relevant episode or podcast, the affected timestamps and your relationship to the rights holder. Give a short explanation. Do not post private contact details in comments or upload identity documents."],
    ["Review","Administrators review reports and can restrict or restore content. If you believe a decision was mistaken, retain evidence of ownership or permission and see Contact. A formal rights notice procedure and designated contact still require review."]
  ]},
  contact:{title:"Contact",sections:[
    ["Report a specific item","Sign in, open the relevant episode, podcast, creator profile or comment and select Report. Include only the information needed to review the issue. Reports are private and are not emergency assistance."],
    ["Appeals, privacy and deletion","A direct support address and a route for people without account access have not been published yet. Appeals, account removal and formal copyright requests cannot be submitted here. Keep the decision date, content link and a brief description for the support team when this channel opens. Never share passwords, sign-in links or sensitive identity documents in public comments."]
  ]}
};
async function draft({params}:PageProps<"/[policy]">){
  const {policy}=await params;
  if(!Object.hasOwn(drafts,policy))notFound();
  return drafts[policy];
}
export async function generateMetadata(props:PageProps<"/[policy]">){
  return {title:(await draft(props)).title+" · MonEcho",robots:{index:false}};
}
export default async function Policy(props:PageProps<"/[policy]">){
  const content=await draft(props);
  return <article className="policy"><h1 className="page-title">{content.title}</h1>
    <p className="draft"><strong>Draft for review before public launch.</strong> These policies and contact arrangements are provisional.</p>
    {content.sections.map(([heading,body])=><section key={heading}><h2>{heading}</h2><p>{body}</p></section>)}
    <p className="mt-6"><Link href="/explore">Explore MonEcho</Link></p>
  </article>;
}
