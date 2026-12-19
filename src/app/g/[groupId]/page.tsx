import GroupTabs from "@/components/GroupTabs";

export default async function GroupPage({
  params,
  searchParams,
}: {
  params: Promise<{ groupId: string }>;
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const { groupId } = await params;
  const { tab } = await searchParams;
  return <GroupTabs groupId={groupId} initialTab={tab} />;
}
