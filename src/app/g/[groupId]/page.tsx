import GroupTabs from "@/components/GroupTabs";

export default async function GroupPage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  const { groupId } = await params;
  return <GroupTabs groupId={groupId} />;
}
