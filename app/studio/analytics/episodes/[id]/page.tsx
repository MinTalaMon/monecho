import { Analytics } from "@/components/studio/analytics";

export const metadata={title:"Analytics · MonEcho Studio"};

export default async function AnalyticsPage(props:PageProps<"/studio/analytics/episodes/[id]">) {
  return <Analytics params={await props.searchParams} episode={(await props.params).id}/>;
}
