import Link from "next/link";
import { Surface } from "@/components/layout/surface";
import {CommunityProvider} from "@/components/community/provider";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { cookies } from "next/headers";
import { AppHeader, AppSidebar, MobileNavigation } from "@/components/layout/navigation";
import { listenerScope } from "@/lib/history";
import { AudioProvider } from "@/components/player/provider";
import { AudioPlayer } from "@/components/player/player";
import { currentUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "MonEcho — The Voice of Mon People",
  description: "A home for Mon-language podcasts, stories and conversations.",
};

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const [user, preferences] = await Promise.all([currentUser(), cookies()]);
  const preference = preferences.get("monecho-theme")?.value;
  const theme = preference === "dark" || preference === "light" ? preference : "system";
  const scope = user ? listenerScope(user.id) : "guest";
  const viewer = user && { name: user.name, role: user.role, image: user.image };
  return <html lang="en" data-theme={theme}><body>
    <a href="#content" className="skip">Skip to content</a>
    <Surface listener={
    <CommunityProvider key={scope} scope={scope}>
    <AudioProvider key={scope} scope={scope}>
      <AppSidebar role={user?.role}/>
      <div className="workspace">
        <AppHeader viewer={viewer} theme={theme}/>
        <main id="content" tabIndex={-1}>{children}</main>
        <footer><nav aria-label="Policies and support">
          <Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/community-guidelines">Community guidelines</Link>
          <Link href="/copyright">Copyright</Link><Link href="/contact">Contact</Link>
        </nav></footer>
      </div>
      <MobileNavigation/>
      <AudioPlayer/>
    </AudioProvider>
    </CommunityProvider>}>
      {children}
    </Surface>
  </body></html>;
}
