import { Analytics } from "@/components/studio/analytics";

export const metadata={title:"Analytics · MonEcho Studio"};

export default async function AnalyticsPage(props:PageProps<"/studio/analytics">) {
  return <Analytics params={await props.searchParams}/>;
}
